import { ArrowRight, Lock } from 'lucide-react';
import { useRouter } from '../contexts/RouterContext';

interface SubscriptionGateCardProps {
  featureName: string;
}

export function SubscriptionGateCard({ featureName }: SubscriptionGateCardProps) {
  const { navigate } = useRouter();

  return (
    <div className="max-w-xl mx-auto my-10 glass-surface-strong rounded-2xl p-8 text-center shadow-sm">
      <div className="w-12 h-12 rounded-xl bg-[#E53935]/10 text-[#E53935] flex items-center justify-center mx-auto mb-4">
        <Lock className="w-6 h-6" />
      </div>
      <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-2">
        Subscription required for {featureName}
      </h2>
      <p className="text-sm text-slate-600 dark:text-slate-400 mb-6 leading-relaxed">
        Choose the Monthly plan ($10 USD/month) or the Annual plan ($30 USD/year) to unlock
        streaming conversations, image generation, voice sessions, and document understanding.
        Access is verified securely on the server via Stripe Billing.
      </p>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => navigate('/pricing')}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#E53935] hover:bg-[#D32F2F] text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0"
        >
          View Plans & Subscribe
          <ArrowRight className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => navigate('/billing')}
          className="px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-sm font-medium transition-colors whitespace-nowrap shrink-0"
        >
          Check Billing Status
        </button>
      </div>
    </div>
  );
}
