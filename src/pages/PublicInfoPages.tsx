import {
  AudioLines,
  Bot,
  CalendarClock,
  Code2,
  FileSearch,
  FileSpreadsheet,
  FileText,
  FolderKanban,
  Globe,
  Image as ImageIcon,
  MessageSquare,
  ShieldCheck,
} from 'lucide-react';
import { PublicFooter } from '../components/PublicFooter';
import { PublicHeader } from '../components/PublicHeader';
import { useRouter } from '../contexts/RouterContext';

const FEATURES = [
  {
    Icon: MessageSquare,
    title: 'Advanced AI Chat',
    description:
      'Stream natural, long-context conversations with Markdown, syntax-highlighted code, LaTeX math, structured outputs, and multimodal image or document attachments.',
  },
  {
    Icon: Globe,
    title: 'Live Web Search',
    description:
      'Ground answers in current web information with clickable source citations returned directly from live search results.',
  },
  {
    Icon: FileSearch,
    title: 'Deep Research',
    description:
      'Run multi-step research briefs with real-time progress tracking, verifiable citations, cancellation controls, and PDF/DOCX exports.',
  },
  {
    Icon: ImageIcon,
    title: 'Image Studio',
    description:
      'Generate and edit images from natural language prompts with persistent gallery history and private authenticated storage.',
  },
  {
    Icon: AudioLines,
    title: 'Voice AI',
    description:
      'Speak naturally with real-time voice sessions, speech-to-text transcription, and eight expressive text-to-speech voices.',
  },
  {
    Icon: Code2,
    title: 'Coding Assistant',
    description:
      'Generate, debug, explain, refactor, review, test, document, and convert code across modern languages in a multi-file syntax-highlighted workspace.',
  },
  {
    Icon: FileText,
    title: 'Document & Artifact Creation',
    description:
      'Export downloadable PDF, Word (DOCX), Excel (XLSX), PowerPoint (PPTX), CSV, TXT, and Markdown deliverables directly from prompts or content.',
  },
  {
    Icon: FileSpreadsheet,
    title: 'Data Analysis & Charts',
    description:
      'Upload CSV or Excel spreadsheets for safe statistical profiling, duplicate detection, missing-value reports, and interactive bar, line, and pie charts.',
  },
  {
    Icon: FolderKanban,
    title: 'Projects & Memory',
    description:
      'Organize conversations and reference files into projects with persistent instructions, alongside user-controlled memory you can toggle or delete anytime.',
  },
  {
    Icon: Bot,
    title: 'Custom AI Assistants',
    description:
      'Build reusable specialist assistants with tailored instructions, icons, and capability presets.',
  },
  {
    Icon: CalendarClock,
    title: 'Scheduled Tasks',
    description:
      'Automate recurring prompts, digests, and briefings on once, hourly, daily, or weekly schedules with pause and resume controls.',
  },
  {
    Icon: ShieldCheck,
    title: 'Privacy & Sharing Controls',
    description:
      'Keep conversations private by default, create revocable read-only share links when needed, export your data as JSON, or delete your account anytime.',
  },
];

export function FeaturesPage() {
  const { navigate } = useRouter();

  return (
    <div className="min-h-screen bg-white dark:bg-[#101010] text-[#171717] dark:text-neutral-100 flex flex-col">
      <PublicHeader />
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-12">
        <div className="max-w-2xl space-y-4">
          <p className="text-xs font-semibold uppercase tracking-widest text-[#E53935]">
            Platform Capabilities
          </p>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#171717] dark:text-white">
            One workspace for thinking, research, creation, and productivity.
          </h1>
          <p className="text-base text-[#737373] dark:text-neutral-400 leading-relaxed">
            CARL GPT combines conversational AI, real-time search, multimodal generation, document engineering, and personal automation in a calm monochrome interface.
          </p>
          <div className="pt-2 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="px-5 py-2.5 rounded-xl bg-[#E53935] hover:bg-[#D32F2F] text-white text-sm font-semibold transition-colors"
            >
              Start Chatting
            </button>
            <button
              type="button"
              onClick={() => navigate('/pricing')}
              className="px-5 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 text-sm font-medium text-[#171717] dark:text-white hover:bg-[#F7F7F7] dark:hover:bg-neutral-800 transition-colors"
            >
              View Pricing
            </button>
          </div>
        </div>

        <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {FEATURES.map(({ Icon, title, description }) => (
            <article
              key={title}
              className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-[#F7F7F7] dark:bg-[#171717] p-6 space-y-3"
            >
              <div className="w-10 h-10 rounded-xl bg-[#171717] dark:bg-white text-white dark:text-[#171717] flex items-center justify-center">
                <Icon className="w-5 h-5" />
              </div>
              <h2 className="text-base font-semibold text-[#171717] dark:text-white">
                {title}
              </h2>
              <p className="text-sm text-[#737373] dark:text-neutral-400 leading-relaxed">
                {description}
              </p>
            </article>
          ))}
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}

export function AboutPage() {
  const { navigate } = useRouter();

  return (
    <div className="min-h-screen bg-white dark:bg-[#101010] text-[#171717] dark:text-neutral-100 flex flex-col">
      <PublicHeader />
      <main className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-8">
        <div className="space-y-4">
          <p className="text-xs font-semibold uppercase tracking-widest text-[#E53935]">
            About CARL GPT
          </p>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#171717] dark:text-white">
            Focused intelligence, without the clutter.
          </h1>
          <p className="text-base text-[#737373] dark:text-neutral-400 leading-relaxed">
            CARL GPT is an independent AI assistant platform built to open straight into the conversation. Instead of burying utility under marketing banners or crowded dashboards, the workspace keeps your focus on the prompt, clear typography, and real tools.
          </p>
        </div>

        <section className="space-y-4 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-[#F7F7F7] dark:bg-[#171717] p-6 sm:p-8">
          <h2 className="text-lg font-bold text-[#171717] dark:text-white">
            Design Principles
          </h2>
          <ul className="space-y-3 text-sm text-[#737373] dark:text-neutral-300 leading-relaxed">
            <li>
              <strong className="text-[#171717] dark:text-white">Chat-first access:</strong> Try CARL GPT immediately as a guest with five free prompts before deciding to create an account.
            </li>
            <li>
              <strong className="text-[#171717] dark:text-white">Privacy &amp; transparency:</strong> All API credentials remain strictly server-side, conversations stay private by default, and shared links can be revoked instantly.
            </li>
            <li>
              <strong className="text-[#171717] dark:text-white">Honest capabilities:</strong> Web citations come from real search results, and unavailable integrations or execution sandboxes are always disclosed clearly.
            </li>
            <li>
              <strong className="text-[#171717] dark:text-white">Straightforward pricing:</strong> Start free with a daily 20,000-token allowance after signup, or upgrade to Pro for $10/month or $30/year.
            </li>
          </ul>
        </section>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="px-5 py-2.5 rounded-xl bg-[#E53935] hover:bg-[#D32F2F] text-white text-sm font-semibold transition-colors"
          >
            Open CARL GPT
          </button>
          <button
            type="button"
            onClick={() => navigate('/features')}
            className="px-5 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 text-sm font-medium text-[#171717] dark:text-white hover:bg-[#F7F7F7] dark:hover:bg-neutral-800 transition-colors"
          >
            Explore Features
          </button>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
