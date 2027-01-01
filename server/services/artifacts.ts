import crypto from 'crypto';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { Document, HeadingLevel, Packer, Paragraph, TextRun } from 'docx';
import * as XLSX from 'xlsx';
import PptxGenJS from 'pptxgenjs';
import { saveUserMediaFile, serverStore, type ArtifactRecord } from './store.ts';

export type ArtifactFormat = 'pdf' | 'docx' | 'xlsx' | 'csv' | 'pptx' | 'txt' | 'md';

const FORMAT_META: Record<ArtifactFormat, { ext: string; mime: string }> = {
  pdf: { ext: 'pdf', mime: 'application/pdf' },
  docx: {
    ext: 'docx',
    mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  },
  xlsx: {
    ext: 'xlsx',
    mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  },
  csv: { ext: 'csv', mime: 'text/csv; charset=utf-8' },
  pptx: {
    ext: 'pptx',
    mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  },
  txt: { ext: 'txt', mime: 'text/plain; charset=utf-8' },
  md: { ext: 'md', mime: 'text/markdown; charset=utf-8' },
};

function sanitizeBaseName(title: string): string {
  const cleaned = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return cleaned || 'carl-gpt-document';
}

function wrapText(text: string, maxChars: number): string[] {
  const lines: string[] = [];
  for (const rawLine of text.split(/\r?\n/)) {
    const trimmed = rawLine.trimEnd();
    if (!trimmed) {
      lines.push('');
      continue;
    }
    let remaining = trimmed;
    while (remaining.length > maxChars) {
      let splitAt = remaining.lastIndexOf(' ', maxChars);
      if (splitAt <= 0) splitAt = maxChars;
      lines.push(remaining.slice(0, splitAt));
      remaining = remaining.slice(splitAt).trimStart();
    }
    lines.push(remaining);
  }
  return lines;
}

function sanitizePdfText(text: string): string {
  // Standard Helvetica in pdf-lib only encodes WinAnsi; strip unsupported Unicode gracefully
  return text.replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF]/g, ' ');
}

function parseTableFromMarkdownOrCsv(content: string): Array<Array<string>> {
  const lines = content
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const rows: Array<Array<string>> = [];
  const pipeLines = lines.filter((l) => l.includes('|'));
  if (pipeLines.length >= 2) {
    for (const line of pipeLines) {
      if (/^\|?[\s\-:|]+\|?$/.test(line)) continue;
      const cells = line
        .replace(/^\|/, '')
        .replace(/\|$/, '')
        .split('|')
        .map((c) => c.trim());
      if (cells.length > 0) rows.push(cells);
    }
    if (rows.length > 0) return rows;
  }

  for (const line of lines) {
    if (line.includes(',')) {
      rows.push(line.split(',').map((c) => c.trim().replace(/^"|"$/g, '')));
    } else {
      rows.push([line]);
    }
  }
  return rows.length > 0 ? rows : [['Content'], [content.slice(0, 500)]];
}

function parseSlides(title: string, content: string): Array<{ heading: string; bullets: string[] }> {
  const sections = content.split(/\n(?=#{1,3}\s+)/);
  const slides: Array<{ heading: string; bullets: string[] }> = [];

  for (const section of sections) {
    const lines = section
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) continue;
    const first = lines[0];
    const heading = first.replace(/^#{1,3}\s+/, '').slice(0, 90);
    const bodyLines = lines
      .slice(1)
      .map((l) => l.replace(/^[-*•\d.]+\s+/, '').trim())
      .filter(Boolean);
    slides.push({
      heading: heading || title,
      bullets: bodyLines.slice(0, 6),
    });
  }

  if (slides.length === 0) {
    const lines = content
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    slides.push({
      heading: title,
      bullets: lines.slice(0, 6),
    });
  }
  return slides.slice(0, 20);
}

export async function generateArtifactBuffer(params: {
  title: string;
  content: string;
  format: ArtifactFormat;
  rows?: Array<Record<string, unknown>>;
}): Promise<Buffer> {
  const { title, content, format, rows } = params;

  if (format === 'txt' || format === 'md') {
    const body =
      format === 'md'
        ? content.startsWith('#')
          ? content
          : `# ${title}\n\n${content}`
        : `${title}\n${'='.repeat(Math.min(title.length, 60))}\n\n${content}`;
    return Buffer.from(body, 'utf8');
  }

  if (format === 'csv') {
    const wb = XLSX.utils.book_new();
    const ws =
      rows && rows.length > 0
        ? XLSX.utils.json_to_sheet(rows)
        : XLSX.utils.aoa_to_sheet(parseTableFromMarkdownOrCsv(content));
    XLSX.utils.book_append_sheet(wb, ws, 'Data');
    const csvString = XLSX.utils.sheet_to_csv(ws);
    return Buffer.from(csvString, 'utf8');
  }

  if (format === 'xlsx') {
    const wb = XLSX.utils.book_new();
    const ws =
      rows && rows.length > 0
        ? XLSX.utils.json_to_sheet(rows)
        : XLSX.utils.aoa_to_sheet(parseTableFromMarkdownOrCsv(content));
    XLSX.utils.book_append_sheet(wb, ws, title.slice(0, 30) || 'Sheet1');
    const out = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
    return out;
  }

  if (format === 'docx') {
    const children: Paragraph[] = [
      new Paragraph({
        text: title,
        heading: HeadingLevel.TITLE,
      }),
      new Paragraph({ text: '' }),
    ];
    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trimEnd();
      if (!line.trim()) {
        children.push(new Paragraph({ text: '' }));
      } else if (line.startsWith('### ')) {
        children.push(new Paragraph({ text: line.slice(4), heading: HeadingLevel.HEADING_3 }));
      } else if (line.startsWith('## ')) {
        children.push(new Paragraph({ text: line.slice(3), heading: HeadingLevel.HEADING_2 }));
      } else if (line.startsWith('# ')) {
        children.push(new Paragraph({ text: line.slice(2), heading: HeadingLevel.HEADING_1 }));
      } else if (/^[-*]\s+/.test(line.trim())) {
        children.push(
          new Paragraph({
            children: [new TextRun(line.trim().replace(/^[-*]\s+/, ''))],
            bullet: { level: 0 },
          }),
        );
      } else {
        children.push(new Paragraph({ children: [new TextRun(line)] }));
      }
    }
    const doc = new Document({
      sections: [{ properties: {}, children }],
    });
    return await Packer.toBuffer(doc);
  }

  if (format === 'pptx') {
    const pptx = new PptxGenJS();
    pptx.author = 'CARL GPT';
    pptx.title = title;

    const titleSlide = pptx.addSlide();
    titleSlide.background = { color: '101010' };
    titleSlide.addText(title, {
      x: 0.7,
      y: 2.2,
      w: 8.6,
      h: 1.2,
      fontSize: 34,
      bold: true,
      color: 'FFFFFF',
      fontFace: 'Arial',
    });
    titleSlide.addText('Generated with CARL GPT', {
      x: 0.7,
      y: 3.6,
      w: 8.6,
      h: 0.5,
      fontSize: 14,
      color: 'E53935',
      fontFace: 'Arial',
    });

    const slides = parseSlides(title, content);
    for (const s of slides) {
      const slide = pptx.addSlide();
      slide.background = { color: 'FFFFFF' };
      slide.addText(s.heading, {
        x: 0.6,
        y: 0.5,
        w: 8.8,
        h: 0.8,
        fontSize: 24,
        bold: true,
        color: '171717',
        fontFace: 'Arial',
      });
      if (s.bullets.length > 0) {
        slide.addText(
          s.bullets.map((b) => ({ text: b, options: { bullet: true, breakLine: true } })),
          {
            x: 0.7,
            y: 1.5,
            w: 8.6,
            h: 3.6,
            fontSize: 15,
            color: '333333',
            fontFace: 'Arial',
            lineSpacingMultiple: 1.25,
          },
        );
      }
    }

    const out = await pptx.write({ outputType: 'nodebuffer' });
    return Buffer.isBuffer(out) ? out : Buffer.from(out as ArrayBuffer);
  }

  // PDF via pdf-lib
  const pdfDoc = await PDFDocument.create();
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const pageWidth = 612;
  const pageHeight = 792;
  const margin = 52;
  let page = pdfDoc.addPage([pageWidth, pageHeight]);
  let y = pageHeight - margin;

  const ensureSpace = (needed: number) => {
    if (y - needed < margin) {
      page = pdfDoc.addPage([pageWidth, pageHeight]);
      y = pageHeight - margin;
    }
  };

  page.drawText(sanitizePdfText(title.slice(0, 90)), {
    x: margin,
    y,
    size: 20,
    font: boldFont,
    color: rgb(0.09, 0.09, 0.09),
  });
  y -= 28;
  page.drawLine({
    start: { x: margin, y },
    end: { x: pageWidth - margin, y },
    thickness: 1,
    color: rgb(0.9, 0.22, 0.21),
  });
  y -= 22;

  const wrapped = wrapText(sanitizePdfText(content), 88);
  for (const raw of wrapped) {
    const isHeading = /^#{1,3}\s+/.test(raw);
    const displayLine = isHeading ? raw.replace(/^#{1,3}\s+/, '') : raw;
    ensureSpace(isHeading ? 22 : 15);
    if (displayLine) {
      page.drawText(displayLine, {
        x: margin,
        y,
        size: isHeading ? 13 : 10.5,
        font: isHeading ? boldFont : font,
        color: isHeading ? rgb(0.08, 0.08, 0.08) : rgb(0.2, 0.2, 0.2),
      });
    }
    y -= isHeading ? 20 : 14;
  }

  const pdfBytes = await pdfDoc.save();
  return Buffer.from(pdfBytes);
}

export async function createAndStoreArtifact(params: {
  userId: string;
  title: string;
  content: string;
  format: ArtifactFormat;
  rows?: Array<Record<string, unknown>>;
  conversationId?: string;
}): Promise<ArtifactRecord> {
  const buffer = await generateArtifactBuffer(params);
  const meta = FORMAT_META[params.format];
  const artifactId = `art_${crypto.randomBytes(10).toString('hex')}`;
  const storedName = `${artifactId}.${meta.ext}`;
  const friendlyName = `${sanitizeBaseName(params.title)}.${meta.ext}`;
  const downloadUrl = saveUserMediaFile(params.userId, storedName, buffer);

  const record: ArtifactRecord = {
    artifactId,
    userId: params.userId,
    title: params.title.slice(0, 140),
    format: params.format,
    fileName: friendlyName,
    mimeType: meta.mime,
    sizeBytes: buffer.length,
    downloadUrl,
    previewText: params.content.slice(0, 1200),
    conversationId: params.conversationId,
    createdAt: new Date().toISOString(),
  };

  serverStore.saveArtifact(record);
  serverStore.incrementUsage(params.userId, { artifactsCreated: 1 });
  serverStore.logAudit(params.userId, 'artifact.create', artifactId, `${params.format.toUpperCase()} ${friendlyName}`);
  return record;
}
