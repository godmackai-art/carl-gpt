import { useState } from 'react';
import { Check, Loader2, ShieldCheck } from 'lucide-react';
import { PublicFooter } from '../components/PublicFooter';
import { PublicHeader } from '../components/PublicHeader';
import { useToast } from '../components/ToastContext';
import { useAuth } from '../contexts/AuthContext';
import { useRouter } from '../contexts/RouterContext';
import { apiFetch } from '../services/api';

interface PricingCardProps {
  title: string;
  eyebrow: string;
  price: string;
  periodLabel: string;
  note?: string;
  features: string[];
  highlighted?: boolean;
  ctaLabel: string;
  isCurrent: boolean;
  loading: boolean;
  disabled: boolean;
  onSelect: () => void;
}

export function PricingCard({
  title,
  eyebrow,
  price,
  periodLabel,
  note,
  features,
  highlighted = false,
  ctaLabel,
  isCurrent,
  loading,
  disabled,
  onSelect,
}: PricingCardProps) {
  return (
    <div
      className={`rounded-2xl p-7 sm:p-8 flex flex-col justify-between transition-all ${
        highlighted
          ? 'glass-surface-strong border-[#E53935]/45 shadow-xl'
          : 'glass-surface'
      }`}
    >
      <div>
        <p
          className={`text-xs font-semibold mb-2 ${
            highlighted ? 'text-[#E53935]' : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          {eyebrow}
        </p>
        <h2 className="text-2xl font-bold text-slate-900 dark:text-white mb-4 font-display">
          {title}
        </h2>
        <div className="flex items-baseline gap-1.5 mb-2">
          <span className="text-5xl font-bold text-slate-900 dark:text-white tabular-nums">
            {price}
          </span>
          <span className="text-sm text-slate-500 dark:text-slate-400">{periodLabel}</span>
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400 mb-6 min-h-[1rem] tabular-nums">
          {note || 'Cancel anytime before your next billing date.'}
        </p>
        <ul className="space-y-3 text-sm text-slate-700 dark:text-slate-300 mb-8">
          {features.map((f) => (
            <li key={f} className="flex items-start gap-2.5">
              <Check className="w-4 h-4 text-[#E53935] mt-0.5 shrink-0" />
              <span>{f}</span>
            </li>
          ))}
        </ul>
      </div>

      <button
        type="button"
        disabled={disabled}
        onClick={onSelect}
        className={`w-full py-3 rounded-xl text-sm font-semibold transition-colors flex items-center justify-center gap-2 disabled:opacity-50 ${
          highlighted
            ? 'bg-[#E53935] hover:bg-[#D32F2F] text-white'
            : 'border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-900 dark:text-white'
        }`}
      >
        {loading && <Loader2 className="w-4 h-4 animate-spin" />}
        {isCurrent ? 'Current Plan' : ctaLabel}
      </button>
    </div>
  );
}

const COMPARISON_ROWS: Array<{ feature: string; monthly: string; annual: string }> = [
  { feature: 'Streaming Chat (Fast, Standard & Reasoning)', monthly: 'Included', annual: 'Included' },
  { feature: 'Image Generation & Reference Editing', monthly: 'Included', annual: 'Included' },
  { feature: 'Voice Mode (WebRTC, STT & 8-Voice TTS)', monthly: 'Included', annual: 'Included' },
  { feature: 'Projects & Organized Workspaces', monthly: 'Included', annual: 'Included' },
  { feature: 'PDF, DOCX, TXT, CSV & Image Uploads', monthly: 'Included', annual: 'Included' },
  { feature: 'Cloud History, Search & JSON Export', monthly: 'Included', annual: 'Included' },
  { feature: 'Effective Monthly Cost', monthly: '$10.00 / mo', annual: '$2.50 / mo' },
  { feature: 'Billing Cadence', monthly: 'Monthly', annual: 'Annually ($30 / yr)' },
];

export function PricingPage() {
  const { firebaseUser, subscription, configStatus } = useAuth();
  const { navigate, search } = useRouter();
  const { showToast } = useToast();
  const [loadingPlan, setLoadingPlan] = useState<'monthly' | 'annual' | null>(null);
  const [error, setError] = useState('');

  const canceled = new URLSearchParams(search).get('checkout') === 'canceled';

  const startCheckout = async (plan: 'monthly' | 'annual') => {
    setError('');
    if (!firebaseUser) {
      navigate('/register');
      return;
    }

    setLoadingPlan(plan);
    try {
      const res = await apiFetch<{ url: string }>('/api/stripe/checkout', {
        method: 'POST',
        body: JSON.stringify({ plan }),
      });
      if (res.url) {
        window.location.assign(res.url);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to start Stripe Checkout.';
      setError(msg);
      showToast(msg, 'error');
    } finally {
      setLoadingPlan(null);
    }
  };

  return (
    <div className="min-h-screen bg-white dark:bg-[#101010] flex flex-col">
      <PublicHeader />
      <main className="flex-1 max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-16 w-full space-y-12">
        <div className="text-center max-w-2xl mx-auto space-y-3">
          <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-slate-900 dark:text-white font-display">
            Choose your CARL GPT plan
          </h1>
          <p className="text-slate-600 dark:text-slate-400">
            Simple recurring billing powered by Stripe. Switch or cancel anytime from your billing
            portal.
          </p>
        </div>

        {canceled && (
          <div className="max-w-2xl mx-auto p-4 rounded-xl bg-amber-500/10 border border-amber-500/25 text-sm text-amber-800 dark:text-amber-200 text-center">
            Checkout was canceled. No charge was made.
          </div>
        )}

        {error && (
          <div className="max-w-2xl mx-auto p-4 rounded-xl bg-rose-500/10 border border-rose-500/25 text-sm text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}

        {configStatus && !configStatus.stripeConfigured && (
          <div className="max-w-2xl mx-auto p-4 rounded-xl glass-surface text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            <strong>Setup notice:</strong> Live Stripe Checkout requires{' '}
            <code className="font-mono">STRIPE_SECRET_KEY</code> and{' '}
            <code className="font-mono">STRIPE_WEBHOOK_SECRET</code> to be configured on the server.
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
          <PricingCard
            title="Monthly"
            eyebrow="Flexible billing"
            price="$10"
            periodLabel="USD / month"
            features={[
              'Streaming OpenAI conversations (Fast, Standard & Reasoning)',
              'Text-to-image generation & reference image editing',
              'Speech transcription, 8-voice TTS & real-time WebRTC voice',
              'Projects, PDF, DOCX, TXT, CSV & image uploads',
              'Automatic cloud chat history & JSON data export',
            ]}
            ctaLabel="Subscribe Monthly ($10/mo)"
            isCurrent={Boolean(subscription?.active && subscription.plan === 'monthly')}
            loading={loadingPlan === 'monthly'}
            disabled={loadingPlan !== null || Boolean(subscription?.active && subscription.plan === 'monthly')}
            onSelect={() => void startCheckout('monthly')}
          />

          <PricingCard
            title="Annual"
            eyebrow="Best value · Save 75% vs. monthly"
            price="$30"
            periodLabel="USD / year"
            note="Equivalent to $2.50 USD per month, billed annually."
            highlighted
            features={[
              'Full access to every feature in Monthly',
              'One annual invoice managed in Stripe Customer Portal',
              'Fair-use quota safeguards for reliable performance',
              'Cancel renewal anytime before next billing cycle',
              'Server-verified entitlement across all devices',
            ]}
            ctaLabel="Subscribe Annually ($30/yr)"
            isCurrent={Boolean(subscription?.active && subscription.plan === 'annual')}
            loading={loadingPlan === 'annual'}
            disabled={loadingPlan !== null || Boolean(subscription?.active && subscription.plan === 'annual')}
            onSelect={() => void startCheckout('annual')}
          />
        </div>

        {/* Comparison Matrix */}
        <section className="glass-surface rounded-2xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200/70 dark:border-white/10">
            <h2 className="text-base font-bold text-slate-900 dark:text-white font-display">
              Plan Comparison
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200/70 dark:border-white/10 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <th className="py-3.5 px-6">Capability</th>
                  <th className="py-3.5 px-6 text-right sm:text-left">Monthly</th>
                  <th className="py-3.5 px-6 text-right sm:text-left text-[#E53935]">
                    Annual
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 dark:divide-white/5 text-sm">
                {COMPARISON_ROWS.map((row) => (
                  <tr key={row.feature}>
                    <td className="py-3.5 px-6 text-slate-800 dark:text-slate-200 font-medium">
                      {row.feature}
                    </td>
                    <td className="py-3.5 px-6 text-right sm:text-left text-xs text-slate-600 dark:text-slate-400 tabular-nums whitespace-nowrap">
                      {row.monthly}
                    </td>
                    <td className="py-3.5 px-6 text-right sm:text-left text-xs font-semibold text-slate-900 dark:text-white tabular-nums whitespace-nowrap">
                      {row.annual}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <div className="flex items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <ShieldCheck className="w-4 h-4 text-[#E53935]" />
          <span>Payments verified via signed Stripe webhooks before granting access.</span>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
