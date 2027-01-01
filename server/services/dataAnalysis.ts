import * as XLSX from 'xlsx';

export interface ColumnProfile {
  name: string;
  type: 'numeric' | 'text' | 'mixed' | 'empty';
  nonNullCount: number;
  missingCount: number;
  uniqueCount: number;
  min?: number;
  max?: number;
  mean?: number;
  median?: number;
  sum?: number;
  topValues?: Array<{ value: string; count: number }>;
}

export interface ChartSpec {
  id: string;
  title: string;
  type: 'bar' | 'line' | 'pie';
  xKey: string;
  yKey: string;
  data: Array<Record<string, string | number>>;
}

export interface DataAnalysisReport {
  sheetName: string;
  sheetNames: string[];
  rowCount: number;
  columnCount: number;
  duplicateRows: number;
  columns: ColumnProfile[];
  sampleRows: Array<Record<string, string | number | null>>;
  charts: ChartSpec[];
  summaryText: string;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function computeMedian(sorted: number[]): number {
  if (sorted.length === 0) return 0;
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) {
    return (sorted[mid - 1] + sorted[mid]) / 2;
  }
  return sorted[mid];
}

function parseNumeric(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val !== 'string') return null;
  const cleaned = val.trim().replace(/[$,%\s]/g, '').replace(/,/g, '');
  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

/**
 * Safely analyzes CSV/XLSX buffers without executing arbitrary code on the host server.
 */
export function analyzeSpreadsheetBuffer(buffer: Buffer): DataAnalysisReport {
  const workbook = XLSX.read(buffer, { type: 'buffer', cellDates: false });
  const sheetNames = workbook.SheetNames;
  const sheetName = sheetNames[0] || 'Sheet1';
  const sheet = workbook.Sheets[sheetName];
  if (!sheet) {
    throw new Error('No readable worksheet found in this file.');
  }

  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: null,
    raw: true,
  });

  const maxRows = 5000;
  const rows = rawRows.slice(0, maxRows);
  const colSet = new Set<string>();
  for (const r of rows) {
    for (const k of Object.keys(r)) colSet.add(k);
  }
  const colNames = Array.from(colSet).slice(0, 60);

  // Detect duplicate rows
  const seenHashes = new Set<string>();
  let duplicateRows = 0;
  for (const r of rows) {
    const key = colNames.map((c) => String(r[c] ?? '')).join('\u0001');
    if (seenHashes.has(key)) duplicateRows += 1;
    else seenHashes.add(key);
  }

  const columns: ColumnProfile[] = colNames.map((name) => {
    let missingCount = 0;
    const nums: number[] = [];
    const valueCounts = new Map<string, number>();

    for (const r of rows) {
      const v = r[name];
      if (v === null || v === undefined || String(v).trim() === '') {
        missingCount += 1;
        continue;
      }
      const strVal = String(v).trim();
      valueCounts.set(strVal, (valueCounts.get(strVal) || 0) + 1);
      const n = parseNumeric(v);
      if (n !== null) nums.push(n);
    }

    const nonNullCount = rows.length - missingCount;
    let type: ColumnProfile['type'] = 'empty';
    if (nonNullCount > 0) {
      if (nums.length === nonNullCount) type = 'numeric';
      else if (nums.length > nonNullCount * 0.6) type = 'mixed';
      else type = 'text';
    }

    const profile: ColumnProfile = {
      name,
      type,
      nonNullCount,
      missingCount,
      uniqueCount: valueCounts.size,
    };

    if (nums.length > 0 && (type === 'numeric' || type === 'mixed')) {
      const sorted = [...nums].sort((a, b) => a - b);
      const sum = sorted.reduce((acc, x) => acc + x, 0);
      profile.min = round2(sorted[0]);
      profile.max = round2(sorted[sorted.length - 1]);
      profile.mean = round2(sum / sorted.length);
      profile.median = round2(computeMedian(sorted));
      profile.sum = round2(sum);
    }

    profile.topValues = Array.from(valueCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([value, count]) => ({ value: value.slice(0, 40), count }));

    return profile;
  });

  // Build up to 3 clean interactive charts for Recharts
  const charts: ChartSpec[] = [];
  const numericCols = columns.filter((c) => c.type === 'numeric' || c.type === 'mixed');
  const categoryCols = columns.filter((c) => c.type === 'text' && c.uniqueCount >= 2 && c.uniqueCount <= 20);

  if (categoryCols.length > 0 && numericCols.length > 0) {
    const cat = categoryCols[0];
    const num = numericCols[0];
    const agg = new Map<string, number>();
    for (const r of rows) {
      const label = String(r[cat.name] ?? 'Unknown').slice(0, 28);
      const val = parseNumeric(r[num.name]);
      if (val !== null) {
        agg.set(label, (agg.get(label) || 0) + val);
      }
    }
    const barData = Array.from(agg.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12)
      .map(([label, value]) => ({ [cat.name]: label, [num.name]: round2(value) }));
    if (barData.length >= 2) {
      charts.push({
        id: 'chart_cat_num',
        title: `${num.name} by ${cat.name}`,
        type: 'bar',
        xKey: cat.name,
        yKey: num.name,
        data: barData,
      });
    }
  }

  if (numericCols.length > 0 && rows.length >= 3) {
    const num = numericCols[0];
    const labelCol = colNames[0] !== num.name ? colNames[0] : null;
    const lineData = rows
      .slice(0, 24)
      .map((r, idx) => ({
        x: labelCol ? String(r[labelCol] ?? `Row ${idx + 1}`).slice(0, 18) : `#${idx + 1}`,
        [num.name]: round2(parseNumeric(r[num.name]) ?? 0),
      }));
    charts.push({
      id: 'chart_trend',
      title: `${num.name} trend (first ${lineData.length} rows)`,
      type: 'line',
      xKey: 'x',
      yKey: num.name,
      data: lineData,
    });
  }

  if (categoryCols.length > 0) {
    const cat = categoryCols[0];
    if (cat.topValues && cat.topValues.length >= 2) {
      charts.push({
        id: 'chart_dist',
        title: `Distribution of ${cat.name}`,
        type: 'pie',
        xKey: 'value',
        yKey: 'count',
        data: cat.topValues.slice(0, 6).map((tv) => ({ value: tv.value, count: tv.count })),
      });
    }
  }

  const sampleRows = rows.slice(0, 10).map((r) => {
    const out: Record<string, string | number | null> = {};
    for (const c of colNames.slice(0, 12)) {
      const v = r[c];
      if (v === null || v === undefined) out[c] = null;
      else if (typeof v === 'number') out[c] = round2(v);
      else out[c] = String(v).slice(0, 120);
    }
    return out;
  });

  const statLines = columns
    .slice(0, 12)
    .map((c) => {
      if (c.type === 'numeric' || c.type === 'mixed') {
        return `- ${c.name} (${c.type}): min=${c.min}, max=${c.max}, mean=${c.mean}, median=${c.median}, missing=${c.missingCount}`;
      }
      return `- ${c.name} (${c.type}): unique=${c.uniqueCount}, missing=${c.missingCount}`;
    })
    .join('\n');

  const summaryText = `Dataset "${sheetName}" — ${rawRows.length} rows, ${colNames.length} columns, ${duplicateRows} duplicate rows.\n\nColumn Profiles:\n${statLines}`;

  return {
    sheetName,
    sheetNames,
    rowCount: rawRows.length,
    columnCount: colNames.length,
    duplicateRows,
    columns,
    sampleRows,
    charts,
    summaryText,
  };
}

export function extractSpreadsheetPreviewText(buffer: Buffer): string {
  const report = analyzeSpreadsheetBuffer(buffer);
  const headerPreview = report.sampleRows
    .slice(0, 6)
    .map((row) => JSON.stringify(row))
    .join('\n');
  return `${report.summaryText}\n\nSample rows:\n${headerPreview}`.slice(0, 40000);
}
