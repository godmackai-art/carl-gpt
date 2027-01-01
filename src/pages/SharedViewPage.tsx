import { useEffect, useState } from 'react';
import { ExternalLink, Loader2, ShieldAlert } from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { MarkdownRenderer } from '../components/MarkdownRenderer';
import { useRouter } from '../contexts/RouterContext';
import { ecosystemApi } from '../services/api';
import type { SharedLink } from '../types';

export function SharedViewPage({ token }: { token: string }) {
  const { navigate } = useRouter();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [share, setShare] = useState<{
    shareId: string;
    resourceType: SharedLink['resourceType'];
    title: string;
    snapshot: SharedLink['snapshot'];
    createdAt: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    ecosystemApi
      .getPublicShare(token)
      .then((res) => {
        if (active) setShare(res.share);
      })
      .catch(() => {
        if (active) setError('This shared link could not be found or has been revoked.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  return (
    <div className="min-h-screen bg-white dark:bg-[#101010] text-[#171717] dark:text-white flex flex-col">
      <header className="h-14 border-b border-neutral-200 dark:border-neutral-800 px-4 sm:px-8 flex items-center justify-between">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="flex items-center gap-2"
        >
          <BrandLogo size="sm" />
        </button>
        <button
          type="button"
          onClick={() => navigate('/')}
          className="px-4 py-1.5 rounded-lg bg-[#E53935] hover:bg-[#D32F2F] text-white text-xs font-semibold transition-colors"
        >
          Open CARL GPT
        </button>
      </header>

      <main className="flex-1 px-4 sm:px-6 py-10 max-w-3xl w-full mx-auto">
        {loading ? (
          <div className="py-24 flex items-center justify-center">
            <Loader2 className="w-6 h-6 animate-spin text-[#E53935]" />
          </div>
        ) : error || !share ? (
          <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-[#F7F7F7] dark:bg-[#171717] p-10 text-center space-y-4">
            <ShieldAlert className="w-10 h-10 mx-auto text-[#E53935]" />
            <h1 className="text-lg font-bold">Link Unavailable</h1>
            <p className="text-sm text-[#737373] dark:text-neutral-400">
              {error || 'This shared item is no longer available.'}
            </p>
            <button
              type="button"
              onClick={() => navigate('/')}
              className="px-5 py-2.5 rounded-xl bg-[#171717] dark:bg-white text-white dark:text-[#171717] text-xs font-semibold"
            >
              Go to CARL GPT
            </button>
          </div>
        ) : (
          <article className="space-y-6">
            <div className="border-b border-neutral-200 dark:border-neutral-800 pb-4 space-y-1">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-[#E53935]">
                Shared {share.resourceType}
              </div>
              <h1 className="text-2xl font-bold font-display">{share.title}</h1>
              <p className="text-xs text-[#737373] dark:text-neutral-400">
                Read-only snapshot shared on {new Date(share.createdAt).toLocaleDateString()}
              </p>
            </div>

            {share.snapshot.messages && share.snapshot.messages.length > 0 && (
              <div className="space-y-4">
                {share.snapshot.messages.map((msg, idx) => (
                  <div
                    key={idx}
                    className={`rounded-2xl p-4 sm:p-5 ${
                      msg.role === 'user'
                        ? 'bg-[#F7F7F7] dark:bg-[#1A1A1A] border border-neutral-200 dark:border-neutral-800'
                        : 'bg-white dark:bg-[#141414] border border-neutral-200/70 dark:border-neutral-800/80'
                    }`}
                  >
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-[#737373] mb-2">
                      {msg.role === 'user' ? 'Prompt' : 'CARL GPT'}
                    </div>
                    <MarkdownRenderer content={msg.content} />
                    {msg.sources && msg.sources.length > 0 && (
                      <div className="mt-3 pt-3 border-t border-neutral-200 dark:border-neutral-800 flex flex-wrap gap-2">
                        {msg.sources.map((src, sIdx) => (
                          <a
                            key={sIdx}
                            href={src.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 dark:border-neutral-700 px-2.5 py-1 text-[11px] hover:border-[#E53935]"
                          >
                            <span className="truncate max-w-[180px]">{src.title || src.url}</span>
                            <ExternalLink className="w-3 h-3 shrink-0" />
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {share.snapshot.markdown && (
              <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-[#F7F7F7] dark:bg-[#171717] p-6">
                <MarkdownRenderer content={share.snapshot.markdown} />
              </div>
            )}

            {share.snapshot.sources && share.snapshot.sources.length > 0 && (
              <div className="space-y-2 pt-2">
                <h2 className="text-xs font-semibold uppercase tracking-wide text-[#737373]">
                  Sources
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {share.snapshot.sources.map((src, i) => (
                    <a
                      key={i}
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between gap-2 rounded-xl border border-neutral-200 dark:border-neutral-800 px-3 py-2 text-xs hover:border-[#E53935]"
                    >
                      <span className="truncate">{src.title || src.url}</span>
                      <ExternalLink className="w-3.5 h-3.5 shrink-0 text-neutral-400" />
                    </a>
                  ))}
                </div>
              </div>
            )}
          </article>
        )}
      </main>
    </div>
  );
}
