import { PublicFooter } from '../components/PublicFooter';
import { PublicHeader } from '../components/PublicHeader';

function LegalShell({ title, updated, children }: { title: string; updated: string; children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#080D19] bg-aurora flex flex-col">
      <PublicHeader />
      <main className="flex-1 max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="glass-surface-strong rounded-2xl p-8 sm:p-10 space-y-6">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-2">Last updated {updated}</p>
            <h1 className="text-3xl font-bold text-slate-900 dark:text-white">{title}</h1>
          </div>
          <div className="space-y-5 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
            {children}
          </div>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}

export function PrivacyPage() {
  return (
    <LegalShell title="Privacy Policy" updated="January 2027">
      <section className="space-y-2">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">1. Information We Collect</h2>
        <p>
          When you create a CARL GPT account, we collect your name, email address, authentication
          provider identifier, and optional profile photo. When you use the workspace, your
          conversations, prompts, uploaded documents, generated image metadata, and usage counters
          are stored under your private user account.
        </p>
      </section>
      <section className="space-y-2">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">2. AI Processing &amp; Subprocessors</h2>
        <p>
          Requests submitted to CARL GPT are forwarded securely from our backend server to the
          OpenAI API using server-side credentials. API keys are never transmitted to or stored in
          your browser. Payments and invoicing are processed by Stripe; CARL GPT does not store
          your full card number.
        </p>
      </section>
      <section className="space-y-2">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">3. Data Isolation &amp; Security</h2>
        <p>
          Firestore and storage rules isolate all conversations, uploads, and generated images to
          your authenticated user ID. Administrative access requires strict verified email
          authorization.
        </p>
      </section>
      <section className="space-y-2">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">4. Export &amp; Deletion</h2>
        <p>
          You can export your profile, conversations, and generated image metadata as JSON at any
          time from Settings. Deleting your account cancels any active Stripe subscription, removes
          server-side media and usage records, and deletes your Firestore history and authentication
          account.
        </p>
      </section>
    </LegalShell>
  );
}

export function TermsPage() {
  return (
    <LegalShell title="Terms & Conditions" updated="January 2027">
      <section className="space-y-2">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">1. Service Scope</h2>
        <p>
          CARL GPT is an independent software platform providing conversational AI, image
          generation and editing, voice transcription, speech synthesis, real-time voice sessions,
          and document understanding powered by configured third-party AI APIs.
        </p>
      </section>
      <section className="space-y-2">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">2. Subscriptions &amp; Billing</h2>
        <p>
          Access to paid features requires an active Monthly ($10 USD/month) or Annual ($30
          USD/year) subscription processed through Stripe. Subscriptions renew automatically until
          canceled via the Stripe Customer Portal. Entitlements are verified exclusively by our
          backend server.
        </p>
      </section>
      <section className="space-y-2">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">3. Fair Use &amp; Acceptable Conduct</h2>
        <p>
          Plans include configurable monthly limits for requests, tokens, images, audio seconds,
          and document uploads to maintain reliable service. Automated scraping, abuse, unlawful
          content, or attempts to bypass authentication or billing controls are prohibited.
        </p>
      </section>
      <section className="space-y-2">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">4. AI Output Disclaimer</h2>
        <p>
          AI-generated text, code, images, and audio may occasionally contain inaccuracies. Always
          verify critical medical, legal, financial, or engineering decisions independently before
          acting on them.
        </p>
      </section>
    </LegalShell>
  );
}
