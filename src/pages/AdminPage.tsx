import { useCallback, useEffect, useState } from 'react';
import { Loader2, RefreshCw, Save, ShieldAlert } from 'lucide-react';
import { useToast } from '../components/ToastContext';
import { useAuth } from '../contexts/AuthContext';
import { WorkspaceLayout } from '../layouts/WorkspaceLayout';
import { apiFetch } from '../services/api';
import type { ModelOption, UsageLimits } from '../types';

interface AdminOverviewData {
  periodKey: string;
  stats: {
    totalUsers: number;
    activeSubscribers: number;
    activeMonthly: number;
    activeAnnual: number;
    mrrUsd: number;
    arrUsd: number;
  };
  usageTotals: {
    textTokens: number;
    aiRequests: number;
    generatedImages: number;
    audioSeconds: number;
    filesProcessed: number;
    estimatedCostUsd: number;
  };
  users: Array<{
    userId: string;
    email: string;
    displayName: string;
    emailVerified: boolean;
    plan: string;
    subscriptionStatus: string;
    monthlyRequests: number;
    monthlyTokens: number;
    estimatedCostUsd: number;
  }>;
  errors: Array<{
    id: string;
    route: string;
    code: string;
    message: string;
    timestamp: string;
  }>;
  limits: UsageLimits;
  models: ModelOption[];
  health: {
    openaiConfigured: boolean;
    stripeConfigured: boolean;
    stripeWebhookConfigured: boolean;
    nodeVersion: string;
    uptimeSeconds: number;
  };
}

export function AdminPage() {
  const { isAdmin } = useAuth();
  const { showToast } = useToast();
  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [limitsDraft, setLimitsDraft] = useState<UsageLimits | null>(null);
  const [modelsDraft, setModelsDraft] = useState<ModelOption[]>([]);

  const load = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    try {
      const overview = await apiFetch<AdminOverviewData>('/api/admin/overview');
      setData(overview);
      setLimitsDraft(overview.limits);
      setModelsDraft(overview.models);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load admin console.', 'error');
    } finally {
      setLoading(false);
    }
  }, [isAdmin, showToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSaveConfig = async () => {
    if (!limitsDraft) return;
    setSaving(true);
    try {
      await apiFetch('/api/admin/config', {
        method: 'POST',
        body: JSON.stringify({ limits: limitsDraft, models: modelsDraft }),
      });
      showToast('Usage limits and model availability updated.', 'success');
      await load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save admin config.', 'error');
    } finally {
      setSaving(false);
    }
  };

  if (!isAdmin) {
    return (
      <WorkspaceLayout pageTitle="Administration">
        <div className="flex-1 flex items-center justify-center p-6">
          <div className="max-w-md glass-surface-strong rounded-2xl p-8 text-center space-y-3">
            <ShieldAlert className="w-10 h-10 text-rose-500 mx-auto" />
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Administrator Access Required
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              This console is restricted to verified administrator accounts listed in the server configuration.
            </p>
          </div>
        </div>
      </WorkspaceLayout>
    );
  }

  return (
    <WorkspaceLayout
      pageTitle="Admin Console"
      headerRight={
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh
        </button>
      }
    >
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="max-w-6xl mx-auto space-y-8">
          {loading || !data ? (
            <div className="py-16 flex justify-center">
              <Loader2 className="w-6 h-6 animate-spin text-[#2563EB]" />
            </div>
          ) : (
            <>
              {/* Key Metrics */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  { label: 'Registered Users', value: String(data.stats.totalUsers) },
                  {
                    label: 'Active Subscribers',
                    value: `${data.stats.activeSubscribers} (${data.stats.activeMonthly} mo / ${data.stats.activeAnnual} yr)`,
                  },
                  { label: 'Estimated MRR', value: `$${data.stats.mrrUsd.toFixed(2)}` },
                  {
                    label: `API Cost (${data.periodKey})`,
                    value: `$${data.usageTotals.estimatedCostUsd.toFixed(4)}`,
                  },
                ].map((kpi) => (
                  <div key={kpi.label} className="glass-surface rounded-2xl p-5">
                    <div className="text-xs text-slate-500 dark:text-slate-400 mb-1">
                      {kpi.label}
                    </div>
                    <div className="text-xl font-bold font-mono text-slate-900 dark:text-white tabular-nums">
                      {kpi.value}
                    </div>
                  </div>
                ))}
              </div>

              {/* System Configuration Health */}
              <div className="glass-surface rounded-2xl p-6 space-y-3">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Provider Configuration Health
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                  <div className="p-3 rounded-xl bg-slate-100/80 dark:bg-slate-800/60">
                    <div className="text-slate-500 dark:text-slate-400">OpenAI API Key</div>
                    <div className="font-semibold text-slate-900 dark:text-white mt-0.5">
                      {data.health.openaiConfigured ? 'Configured' : 'Missing OPENAI_API_KEY'}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-100/80 dark:bg-slate-800/60">
                    <div className="text-slate-500 dark:text-slate-400">Stripe Secret Key</div>
                    <div className="font-semibold text-slate-900 dark:text-white mt-0.5">
                      {data.health.stripeConfigured ? 'Configured' : 'Missing STRIPE_SECRET_KEY'}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-100/80 dark:bg-slate-800/60">
                    <div className="text-slate-500 dark:text-slate-400">Stripe Webhook Secret</div>
                    <div className="font-semibold text-slate-900 dark:text-white mt-0.5">
                      {data.health.stripeWebhookConfigured ? 'Configured' : 'Missing STRIPE_WEBHOOK_SECRET'}
                    </div>
                  </div>
                </div>
              </div>

              {/* Limits & Model Config */}
              {limitsDraft && (
                <div className="glass-surface-strong rounded-2xl p-6 space-y-6">
                  <div className="flex items-center justify-between gap-4">
                    <h2 className="text-base font-bold text-slate-900 dark:text-white">
                      Usage Limits &amp; Available Models
                    </h2>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleSaveConfig()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold disabled:opacity-50"
                    >
                      {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                      Save Configuration
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-xs">
                    {(
                      [
                        ['monthlyRequests', 'Monthly Requests'],
                        ['monthlyTokens', 'Monthly Tokens'],
                        ['monthlyImages', 'Monthly Images'],
                        ['monthlyAudioSeconds', 'Audio Seconds / Mo'],
                        ['monthlyFiles', 'Files Processed / Mo'],
                        ['requestsPerMinute', 'Rate Limit / Min'],
                      ] as Array<[keyof UsageLimits, string]>
                    ).map(([key, label]) => (
                      <div key={key}>
                        <label className="block text-slate-600 dark:text-slate-400 mb-1">
                          {label}
                        </label>
                        <input
                          type="number"
                          value={limitsDraft[key]}
                          onChange={(e) =>
                            setLimitsDraft({
                              ...limitsDraft,
                              [key]: Number(e.target.value),
                            })
                          }
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono tabular-nums"
                        />
                      </div>
                    ))}
                  </div>

                  <div className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-4">
                    {modelsDraft.map((m, idx) => (
                      <div
                        key={`${m.tier}-${idx}`}
                        className="flex flex-wrap items-center justify-between gap-3 py-2"
                      >
                        <div className="flex items-center gap-3 flex-1 min-w-[200px]">
                          <input
                            type="checkbox"
                            checked={m.enabled}
                            onChange={(e) => {
                              const next = [...modelsDraft];
                              next[idx] = { ...m, enabled: e.target.checked };
                              setModelsDraft(next);
                            }}
                            className="w-4 h-4 accent-[#2563EB]"
                          />
                          <div className="text-xs">
                            <span className="font-semibold text-slate-900 dark:text-white">
                              {m.label}
                            </span>{' '}
                            <span className="text-slate-500">· {m.description}</span>
                          </div>
                        </div>
                        <input
                          type="text"
                          value={m.id}
                          onChange={(e) => {
                            const next = [...modelsDraft];
                            next[idx] = { ...m, id: e.target.value };
                            setModelsDraft(next);
                          }}
                          className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-xs w-48"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Registered Users Table */}
              <div className="glass-surface rounded-2xl overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    Registered Users
                  </h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-100/80 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300">
                      <tr>
                        <th className="px-4 py-3 font-semibold">User</th>
                        <th className="px-4 py-3 font-semibold">Plan</th>
                        <th className="px-4 py-3 font-semibold">Status</th>
                        <th className="px-4 py-3 font-semibold text-right">Requests</th>
                        <th className="px-4 py-3 font-semibold text-right">Tokens</th>
                        <th className="px-4 py-3 font-semibold text-right">Est. Cost</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800">
                      {data.users.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                            No users recorded yet.
                          </td>
                        </tr>
                      ) : (
                        data.users.map((u) => (
                          <tr key={u.userId} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                            <td className="px-4 py-3">
                              <div className="font-medium text-slate-900 dark:text-white">
                                {u.displayName}
                              </div>
                              <div className="text-slate-500">{u.email}</div>
                            </td>
                            <td className="px-4 py-3 capitalize">{u.plan}</td>
                            <td className="px-4 py-3 capitalize">{u.subscriptionStatus}</td>
                            <td className="px-4 py-3 text-right font-mono tabular-nums">
                              {u.monthlyRequests.toLocaleString()}
                            </td>
                            <td className="px-4 py-3 text-right font-mono tabular-nums">
                              {u.monthlyTokens.toLocaleString()}
                            </td>
                            <td className="px-4 py-3 text-right font-mono tabular-nums">
                              ${u.estimatedCostUsd.toFixed(4)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Service Errors Log */}
              <div className="glass-surface rounded-2xl p-6 space-y-3">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Recent Service Errors
                </h2>
                {data.errors.length === 0 ? (
                  <p className="text-xs text-slate-500">No backend service errors recorded.</p>
                ) : (
                  <div className="space-y-2 max-h-64 overflow-y-auto">
                    {data.errors.map((err) => (
                      <div
                        key={err.id}
                        className="p-3 rounded-xl bg-rose-500/5 border border-rose-500/15 text-xs"
                      >
                        <div className="flex items-center justify-between text-slate-500 mb-0.5 font-mono">
                          <span>
                            {err.route} · {err.code}
                          </span>
                          <span>{new Date(err.timestamp).toLocaleString()}</span>
                        </div>
                        <p className="text-slate-800 dark:text-slate-200">{err.message}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </WorkspaceLayout>
  );
}
