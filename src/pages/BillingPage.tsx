import { useEffect, useState } from 'react';
import { CreditCard, ExternalLink, Loader2, RefreshCw } from 'lucide-react';
import { useToast } from '../components/ToastContext';
import { useAuth } from '../contexts/AuthContext';
import { useRouter } from '../contexts/RouterContext';
import { WorkspaceLayout } from '../layouts/WorkspaceLayout';
import { apiFetch } from '../services/api';

function UsageBar({
  label,
  value,
  max,
  unit = '',
}: {
  label: string;
  value: number;
  max: number;
  unit?: string;
}) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-slate-700 dark:text-slate-300">{label}</span>
        <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
          {value.toLocaleString()} / {max.toLocaleString()}
          {unit}
        </span>
      </div>
      <div className="h-2 rounded-full bg-neutral-200 dark:bg-neutral-800 overflow-hidden">
        <div
          className="h-full rounded-full bg-[#E53935] transition-all"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

export function BillingPage() {
  const { subscription, usage, dailyUsage, limits, refreshSubscription, refreshUsage } = useAuth();
  const { navigate, search } = useRouter();
  const { showToast } = useToast();
  const [syncing, setSyncing] = useState(false);
  const [portalLoading, setPortalLoading] = useState(false);

  const checkoutSuccess = new URLSearchParams(search).get('checkout') === 'success';

  useEffect(() => {
    if (checkoutSuccess) {
      setSyncing(true);
      refreshSubscription(true)
        .then((sub) => {
          if (sub?.active) {
            showToast('Subscription verified and active.', 'success');
          }
        })
        .finally(() => setSyncing(false));
    }
    void refreshUsage();
  }, [checkoutSuccess, refreshSubscription, refreshUsage, showToast]);

  const handleSync = async () => {
    setSyncing(true);
    try {
      await refreshSubscription(true);
      await refreshUsage();
      showToast('Billing status synced with Stripe.', 'info');
    } finally {
      setSyncing(false);
    }
  };

  const handleOpenPortal = async () => {
    setPortalLoading(true);
    try {
      const res = await apiFetch<{ url: string }>('/api/stripe/portal', { method: 'POST' });
      if (res.url) window.location.assign(res.url);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to open Customer Portal.', 'error');
    } finally {
      setPortalLoading(false);
    }
  };

  const active = Boolean(subscription?.active);
  const planLabel =
    subscription?.plan === 'annual'
      ? 'Annual Plan ($30 USD / year)'
      : subscription?.plan === 'monthly'
        ? 'Monthly Plan ($10 USD / month)'
        : 'No Active Plan';

  return (
    <WorkspaceLayout pageTitle="Account & Billing">
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="max-w-4xl mx-auto space-y-6">
          {checkoutSuccess && (
            <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-sm text-emerald-800 dark:text-emerald-200">
              Thank you for subscribing. Access activates automatically once the server confirms your signed Stripe payment record.
            </div>
          )}

          {/* Plan Status */}
          <div className="glass-surface-strong rounded-2xl p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <CreditCard className="w-4 h-4 text-[#E53935] dark:text-[#EF5350]" />
                <span>Current Subscription</span>
              </div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">{planLabel}</h2>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Status: <strong className="capitalize">{subscription?.status || 'inactive'}</strong>
                {subscription?.currentPeriodEnd && (
                  <>
                    {' · '}
                    {subscription.cancelAtPeriodEnd ? 'Ends' : 'Renews'}{' '}
                    {new Date(subscription.currentPeriodEnd).toLocaleDateString()}
                  </>
                )}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                disabled={syncing}
                onClick={() => void handleSync()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                {syncing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                Verify Status
              </button>

              {subscription?.hasStripeCustomer ? (
                <button
                  type="button"
                  disabled={portalLoading}
                  onClick={() => void handleOpenPortal()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#E53935] hover:bg-[#D32F2F] text-white text-xs font-semibold"
                >
                  {portalLoading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <ExternalLink className="w-3.5 h-3.5" />
                  )}
                  Manage Billing
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => navigate('/pricing')}
                  className="px-4 py-2 rounded-xl bg-[#E53935] hover:bg-[#D32F2F] text-white text-xs font-semibold"
                >
                  {active ? 'Change Plan' : 'Choose a Plan'}
                </button>
              )}
            </div>
          </div>

          {/* Daily Free Token Allowance */}
          {dailyUsage && (
            <div className="bg-[#F7F7F7] dark:bg-[#171717] border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6 sm:p-7 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-[#171717] dark:text-white">
                    Daily AI Token Allowance
                  </h3>
                  <p className="text-xs text-[#737373] dark:text-neutral-400">
                    Resets daily at 00:00 UTC · Next reset {new Date(dailyUsage.resetAt).toLocaleString()}
                  </p>
                </div>
                <span className="text-xs font-semibold text-[#E53935] tabular-nums">
                  {dailyUsage.remainingTokens.toLocaleString()} / {dailyUsage.dailyAllowance.toLocaleString()} tokens remaining today.
                </span>
              </div>
              <UsageBar
                label="Today's Tokens Consumed"
                value={dailyUsage.totalTokens}
                max={dailyUsage.dailyAllowance}
              />
            </div>
          )}

          {/* Usage Breakdown */}
          <div className="glass-surface rounded-2xl p-6 sm:p-7 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Monthly Usage
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Billing period {usage?.periodKey || 'current'} · Fair-use safeguards
                </p>
              </div>
              <div className="text-right">
                <div className="text-xs text-slate-500 dark:text-slate-400">Estimated API cost</div>
                <div className="text-base font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                  ${(usage?.estimatedCostUsd || 0).toFixed(4)}
                </div>
              </div>
            </div>

            {usage && limits ? (
              <div className="space-y-4">
                <UsageBar label="AI Requests" value={usage.aiRequests} max={limits.monthlyRequests} />
                <UsageBar label="Text Tokens" value={usage.textTokens} max={limits.monthlyTokens} />
                <UsageBar label="Generated & Edited Images" value={usage.generatedImages} max={limits.monthlyImages} />
                <UsageBar label="Voice & Audio" value={usage.audioSeconds} max={limits.monthlyAudioSeconds} unit="s" />
                <UsageBar label="Files Processed" value={usage.filesProcessed} max={limits.monthlyFiles} />
              </div>
            ) : (
              <p className="text-sm text-slate-500">Usage data will populate once you start using CARL GPT.</p>
            )}
          </div>

          {/* Ecosystem Usage Metering */}
          {usage && (
            <div className="bg-[#F7F7F7] dark:bg-[#171717] border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6 sm:p-7 space-y-4">
              <div>
                <h3 className="text-base font-bold text-[#171717] dark:text-white">
                  Multimodal &amp; Workspace Activity
                </h3>
                <p className="text-xs text-[#737373] dark:text-neutral-400">
                  Separate counts for research briefs, spreadsheet analyses, generated files, and automation steps.
                </p>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { label: 'Research Briefs', value: usage.researchJobs || 0 },
                  { label: 'Data Analyses', value: usage.dataAnalyses || 0 },
                  { label: 'Artifacts Created', value: usage.artifactsCreated || 0 },
                  { label: 'Agent / Task Steps', value: usage.agentSteps || 0 },
                ].map((metric) => (
                  <div
                    key={metric.label}
                    className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#101010] p-4"
                  >
                    <div className="text-[11px] font-medium text-[#737373] dark:text-neutral-400">
                      {metric.label}
                    </div>
                    <div className="text-xl font-bold text-[#171717] dark:text-white tabular-nums mt-1">
                      {metric.value.toLocaleString()}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </WorkspaceLayout>
  );
}
