import { useState } from 'react';
import {
  ArrowRight,
  AudioLines,
  Check,
  ChevronDown,
  FileText,
  History,
  Image as ImageIcon,
  MessageSquare,
  Wrench,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { PublicFooter } from '../components/PublicFooter';
import { PublicHeader } from '../components/PublicHeader';
import { useAuth } from '../contexts/AuthContext';
import { useRouter } from '../contexts/RouterContext';

const FEATURES = [
  {
    num: '01.',
    title: 'AI Conversations',
    description:
      'Multi-turn streaming answers with Markdown formatting, syntax-highlighted code blocks, comparison tables, and mathematical equations.',
    icon: MessageSquare,
    span: 'md:col-span-2',
  },
  {
    num: '02.',
    title: 'AI Image Creation',
    description:
      'Generate crisp original artwork from text prompts or edit uploaded reference images, then download and revisit every creation in your gallery.',
    icon: ImageIcon,
    span: 'md:col-span-1',
  },
  {
    num: '03.',
    title: 'Voice Conversations',
    description:
      'Record speech for fast transcription, listen to natural text-to-speech playback across selectable voices, or talk live via WebRTC voice sessions.',
    icon: AudioLines,
    span: 'md:col-span-1',
  },
  {
    num: '04.',
    title: 'File Understanding',
    description:
      'Upload PDF, DOCX, TXT, CSV, and image files securely to ask questions, summarize reports, extract tables, and analyze visual context.',
    icon: FileText,
    span: 'md:col-span-2',
  },
  {
    num: '05.',
    title: 'Smart Assistance',
    description:
      'Switch between fast, balanced, and advanced reasoning models, request structured JSON outputs, and rely on built-in calculation and date tools.',
    icon: Wrench,
    span: 'md:col-span-1',
  },
  {
    num: '06.',
    title: 'Conversation History',
    description:
      'Every thread saves automatically to your private cloud account so you can search, rename, pin, export, and resume discussions across devices.',
    icon: History,
    span: 'md:col-span-2',
  },
];

const FAQS = [
  {
    q: 'How do the Monthly and Annual subscriptions work?',
    a: 'Choose either $10 USD per month or $30 USD per year (a 75% annual savings). Both plans grant full access to conversational AI, image generation and editing, voice transcription, text-to-speech, real-time voice sessions, and file uploads, subject to transparent fair-use limits.',
  },
  {
    q: 'What AI capabilities are included in CARL GPT?',
    a: 'CARL GPT connects securely through a server-side OpenAI integration supporting streaming multi-turn chat, reasoning models, tool calling, structured outputs, image creation and editing, speech-to-text, text-to-speech, WebRTC real-time voice, and PDF/DOCX/TXT/CSV/image analysis.',
  },
  {
    q: 'How is my conversation data kept private?',
    a: 'Your conversations, generated images, uploaded files, and profile settings are isolated to your authenticated user ID with strict database and storage security rules. No API keys are ever exposed in the browser, and you can export or permanently delete your account data anytime.',
  },
  {
    q: 'How are payments verified and secured?',
    a: 'All billing runs through Stripe Checkout and Stripe Billing. Premium access is activated only after the server verifies a signed Stripe webhook or active Stripe subscription record—never based on client-side redirects alone.',
  },
  {
    q: 'Can I cancel or switch my subscription anytime?',
    a: 'Yes. Open Account & Billing to launch the Stripe Customer Portal, where you can switch between Monthly and Annual plans, update payment methods, review invoices, or cancel renewal in a couple of clicks.',
  },
];

type PreviewTab = 'chat' | 'image' | 'voice';

export function LandingPage() {
  const { navigate } = useRouter();
  const { firebaseUser } = useAuth();
  const [previewTab, setPreviewTab] = useState<PreviewTab>('chat');
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#080D19] bg-aurora flex flex-col">
      <PublicHeader />

      <main className="flex-1">
        {/* Hero Section */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-16 pb-20 lg:pt-24 lg:pb-28">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-6 space-y-6">
              <BrandLogo variant="lockup" size="md" />

              <h1 className="text-[clamp(2.35rem,4.4vw,3.9rem)] font-bold leading-[1.08] tracking-tight text-slate-900 dark:text-white">
                Meet your new intelligent assistant.
              </h1>

              <p className="text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
                Chat, create, explore and bring your ideas to life with CARL GPT.
              </p>

              <div className="flex flex-wrap items-center gap-3.5 pt-2">
                <button
                  type="button"
                  onClick={() => navigate(firebaseUser ? '/chat' : '/register')}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold shadow-sm transition-colors whitespace-nowrap shrink-0"
                >
                  {firebaseUser ? 'Open CARL GPT' : 'Get Started'}
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => navigate('#features')}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-xl glass-surface text-slate-800 dark:text-slate-100 hover:bg-white dark:hover:bg-slate-800/80 text-sm font-medium transition-colors whitespace-nowrap shrink-0"
                >
                  Explore Features
                </button>
              </div>

              <div className="pt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-500 dark:text-slate-400">
                <span>Monthly $10 USD</span>
                <span aria-hidden="true">·</span>
                <span>Annual $30 USD</span>
                <span aria-hidden="true">·</span>
                <span>Cancel anytime via Stripe</span>
              </div>
            </div>

            {/* Interactive Workspace Preview */}
            <div className="lg:col-span-6">
              <div className="glass-surface-strong rounded-2xl shadow-xl overflow-hidden">
                <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200/80 dark:border-slate-700/60">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Workspace Preview
                    </span>
                  </div>
                  <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100/90 dark:bg-slate-800/90">
                    {(['chat', 'image', 'voice'] as PreviewTab[]).map((tab) => (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => setPreviewTab(tab)}
                        className={`px-3 py-1 rounded-md text-xs font-medium capitalize transition-colors whitespace-nowrap ${
                          previewTab === tab
                            ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {tab}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="p-5 sm:p-6 min-h-[320px] flex flex-col justify-between">
                  {previewTab === 'chat' && (
                    <div className="space-y-4">
                      <div className="flex justify-end">
                        <div className="max-w-[82%] rounded-2xl rounded-tr-sm bg-[#2563EB] text-white px-4 py-2.5 text-sm leading-relaxed">
                          Summarize the attached Q4 forecast CSV and highlight the top revenue driver.
                        </div>
                      </div>
                      <div className="flex justify-start">
                        <div className="max-w-[90%] rounded-2xl rounded-tl-sm bg-slate-100/90 dark:bg-slate-800/80 text-slate-800 dark:text-slate-200 px-4 py-3 text-sm leading-relaxed space-y-2.5">
                          <p>
                            Annual subscriptions accounted for the largest lift in Q4 net recurring revenue.
                          </p>
                          <div className="rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 text-xs font-mono">
                            <div className="grid grid-cols-3 px-3 py-1.5 bg-slate-200/70 dark:bg-slate-900/70 font-semibold">
                              <span>Plan</span>
                              <span className="text-right">Price</span>
                              <span className="text-right">Savings</span>
                            </div>
                            <div className="grid grid-cols-3 px-3 py-1.5 border-t border-slate-200/70 dark:border-slate-700">
                              <span>Monthly</span>
                              <span className="text-right tabular-nums">$10 / mo</span>
                              <span className="text-right tabular-nums">—</span>
                            </div>
                            <div className="grid grid-cols-3 px-3 py-1.5 border-t border-slate-200/70 dark:border-slate-700">
                              <span>Annual</span>
                              <span className="text-right tabular-nums">$30 / yr</span>
                              <span className="text-right tabular-nums text-[#2563EB] dark:text-[#22D3EE]">75%</span>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {previewTab === 'image' && (
                    <div className="space-y-4">
                      <div className="rounded-xl p-5 bg-gradient-to-br from-[#2563EB]/15 via-[#22D3EE]/15 to-[#8B5CF6]/20 border border-slate-200/60 dark:border-slate-700/50 flex flex-col items-center justify-center h-48 text-center">
                        <ImageIcon className="w-8 h-8 text-[#2563EB] dark:text-[#22D3EE] mb-2" />
                        <p className="text-sm font-medium text-slate-900 dark:text-white">
                          Text-to-Image &amp; Reference Editing
                        </p>
                        <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 max-w-xs">
                          Prompt, choose resolution and quality, inspect revised prompts, and save straight to your private gallery.
                        </p>
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center justify-between">
                        <span>Prompt: Architectural glass pavilion at dusk</span>
                        <span className="font-mono tabular-nums">1024×1024</span>
                      </div>
                    </div>
                  )}

                  {previewTab === 'voice' && (
                    <div className="flex flex-col items-center justify-center h-56 text-center space-y-5">
                      <div className="w-20 h-20 rounded-full bg-gradient-to-br from-[#2563EB] via-[#22D3EE] to-[#8B5CF6] p-0.5 shadow-lg">
                        <div className="w-full h-full rounded-full bg-white dark:bg-[#0B1221] flex items-center justify-center">
                          <AudioLines className="w-8 h-8 text-[#2563EB] dark:text-[#22D3EE]" />
                        </div>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">
                          Speak naturally with real-time WebRTC audio
                        </p>
                        <p className="text-xs text-slate-600 dark:text-slate-400 max-w-xs mx-auto">
                          Switch between microphone transcription, spoken replies in 8 natural voices, and live voice conversations.
                        </p>
                      </div>
                    </div>
                  )}

                  <div className="mt-6 pt-3 border-t border-slate-200/70 dark:border-slate-700/60 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span>Protected server-side OpenAI integration</span>
                    <button
                      type="button"
                      onClick={() => navigate(firebaseUser ? '/chat' : '/register')}
                      className="font-medium text-[#2563EB] dark:text-[#22D3EE] hover:underline"
                    >
                      Try Workspace
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Features Section */}
        <section id="features" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20">
          <div className="max-w-2xl mb-12">
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white mb-4">
              Everything you need in one assistant workspace
            </h2>
            <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
              Built for writing, engineering, research, design exploration, and daily productivity—backed by private cloud persistence.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {FEATURES.map((feat) => {
              const Icon = feat.icon;
              return (
                <div
                  key={feat.num}
                  className={`${feat.span} glass-surface rounded-2xl p-6 sm:p-7 hover:bg-white/90 dark:hover:bg-slate-900/80 transition-colors flex flex-col justify-between gap-4`}
                >
                  <div className="flex items-start justify-between gap-4">
                    <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {feat.num}
                    </span>
                    <Icon className="w-5 h-5 text-[#2563EB] dark:text-[#22D3EE] shrink-0" />
                  </div>
                  <div>
                    <h3 className="text-lg font-semibold text-slate-900 dark:text-white mb-2">
                      {feat.title}
                    </h3>
                    <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                      {feat.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20">
          <div className="max-w-2xl mb-12">
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white mb-3">
              How it works
            </h2>
            <p className="text-slate-600 dark:text-slate-400">
              Get started in under two minutes with secure sign-in and instant subscription activation.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              {
                step: '01',
                title: 'Create an account',
                body: 'Sign up with Google or email and password. Your private profile and cloud history initialize automatically.',
              },
              {
                step: '02',
                title: 'Choose a subscription',
                body: 'Pick the $10/month Monthly plan or $30/year Annual plan securely through Stripe Checkout.',
              },
              {
                step: '03',
                title: 'Start chatting with CARL GPT',
                body: 'Converse with streaming AI, generate and edit images, talk by voice, and analyze uploaded documents.',
              },
            ].map((item) => (
              <div key={item.step} className="glass-surface rounded-2xl p-6 sm:p-7 space-y-3">
                <div className="font-mono text-2xl font-bold text-[#2563EB] dark:text-[#22D3EE] tabular-nums">
                  {item.step}
                </div>
                <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                  {item.title}
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  {item.body}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Pricing Section */}
        <section id="pricing" className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-20">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white mb-3">
              Simple, transparent pricing
            </h2>
            <p className="text-slate-600 dark:text-slate-400">
              Every plan includes full access to chat, image creation, voice AI, and document uploads with fair-use protections.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
            <div className="glass-surface rounded-2xl p-7 sm:p-8 flex flex-col justify-between">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
                  Flexible month-to-month
                </p>
                <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-4">
                  Monthly Plan
                </h3>
                <div className="flex items-baseline gap-1.5 mb-6">
                  <span className="text-4xl font-bold text-slate-900 dark:text-white tabular-nums">
                    $10
                  </span>
                  <span className="text-sm text-slate-500 dark:text-slate-400">USD / month</span>
                </div>
                <ul className="space-y-3 text-sm text-slate-700 dark:text-slate-300 mb-8">
                  {[
                    'Streaming AI chat with Fast, Standard & Reasoning models',
                    'Text-to-image generation & reference image editing',
                    'Speech transcription, 8-voice TTS & real-time voice',
                    'PDF, DOCX, TXT, CSV & image uploads',
                    'Cloud conversation history & data export',
                  ].map((line) => (
                    <li key={line} className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-[#2563EB] dark:text-[#22D3EE] mt-0.5 shrink-0" />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <button
                type="button"
                onClick={() => navigate('/pricing')}
                className="w-full py-3 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-900 dark:text-white text-sm font-semibold transition-colors"
              >
                Choose Monthly
              </button>
            </div>

            <div className="glass-surface-strong rounded-2xl p-7 sm:p-8 border-[#2563EB]/40 dark:border-[#22D3EE]/40 flex flex-col justify-between shadow-lg">
              <div>
                <p className="text-xs font-semibold text-[#2563EB] dark:text-[#22D3EE] mb-2">
                  Best value · Save 75% annually
                </p>
                <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-4">
                  Annual Plan
                </h3>
                <div className="flex items-baseline gap-1.5 mb-6">
                  <span className="text-4xl font-bold text-slate-900 dark:text-white tabular-nums">
                    $30
                  </span>
                  <span className="text-sm text-slate-500 dark:text-slate-400">
                    USD / year ($2.50/mo)
                  </span>
                </div>
                <ul className="space-y-3 text-sm text-slate-700 dark:text-slate-300 mb-8">
                  {[
                    'Everything included in the Monthly Plan',
                    'Locked-in annual billing via Stripe Checkout',
                    'Single yearly invoice with instant Customer Portal access',
                    'Priority support and full usage dashboard',
                    'Cancel renewal anytime before the next billing date',
                  ].map((line) => (
                    <li key={line} className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-[#2563EB] dark:text-[#22D3EE] mt-0.5 shrink-0" />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <button
                type="button"
                onClick={() => navigate('/pricing')}
                className="w-full py-3 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold transition-colors"
              >
                Choose Annual
              </button>
            </div>
          </div>
        </section>

        {/* FAQ Section */}
        <section id="faq" className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-20">
          <h2 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white mb-8 text-center">
            Frequently asked questions
          </h2>
          <div className="space-y-3">
            {FAQS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={item.q} className="glass-surface rounded-xl overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full flex items-center justify-between gap-4 px-5 py-4 text-left text-sm sm:text-base font-medium text-slate-900 dark:text-white hover:bg-slate-50/50 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      className={`w-4 h-4 text-slate-500 shrink-0 transition-transform ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-5 pb-5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </main>

      <PublicFooter />
    </div>
  );
}
