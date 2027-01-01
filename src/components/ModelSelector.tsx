import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Lock } from 'lucide-react';
import type { ModelOption } from '../types';

interface ModelSelectorProps {
  models: ModelOption[];
  selectedId: string;
  onChange: (modelId: string) => void;
  isPremium?: boolean;
  isGuest?: boolean;
}

const FALLBACK_MODELS: ModelOption[] = [
  {
    id: 'gpt-4.1-nano',
    label: 'Fast',
    tier: 'fast',
    description: 'Quick everyday answers, summaries, and translations.',
    enabled: true,
  },
  {
    id: 'gpt-4.1-mini',
    label: 'General purpose',
    tier: 'standard',
    description: 'Balanced writing, code generation, and analysis.',
    enabled: true,
  },
  {
    id: 'o4-mini',
    label: 'Advanced reasoning',
    tier: 'reasoning',
    description: 'Multi-step mathematics, architecture, and deep analysis.',
    enabled: true,
  },
];

export function ModelSelector({
  models,
  selectedId,
  onChange,
  isPremium = false,
  isGuest = false,
}: ModelSelectorProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);
  const available = models.length > 0 ? models : FALLBACK_MODELS;
  const active = available.find((m) => m.id === selectedId) || available[0];

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  if (isGuest) {
    return (
      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 text-sm font-semibold text-[#171717] dark:text-white whitespace-nowrap shrink-0">
        <span>CARL GPT</span>
      </div>
    );
  }

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl hover:bg-[#F7F7F7] dark:hover:bg-neutral-800/80 transition-colors text-sm font-semibold text-[#171717] dark:text-white whitespace-nowrap shrink-0"
      >
        <span>{active.label}</span>
        <ChevronDown className={`w-3.5 h-3.5 text-[#737373] transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div
          role="listbox"
          className="absolute left-0 top-11 z-40 w-72 sm:w-80 bg-white dark:bg-[#171717] rounded-2xl shadow-xl border border-neutral-200 dark:border-neutral-800 p-2 space-y-1"
        >
          <div className="px-2.5 py-1.5 text-[11px] font-medium text-[#737373] dark:text-neutral-400">
            Response mode
          </div>
          {available.map((m) => {
            const isSelected = m.id === active.id;
            const locked = m.tier === 'reasoning' && !isPremium;
            return (
              <button
                key={m.id}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => {
                  onChange(m.id);
                  setOpen(false);
                }}
                className={`w-full flex items-start justify-between gap-3 px-3 py-2.5 rounded-xl text-left transition-colors ${
                  isSelected
                    ? 'bg-[#E53935]/10'
                    : 'hover:bg-[#F7F7F7] dark:hover:bg-neutral-800/70'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-semibold text-[#171717] dark:text-white">
                      {m.label}
                    </span>
                    {locked && (
                      <span className="inline-flex items-center gap-0.5 text-[10px] font-medium text-[#E53935]">
                        <Lock className="w-2.5 h-2.5" />
                        Premium
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#737373] dark:text-neutral-400 mt-0.5 leading-snug">
                    {m.description}
                  </p>
                </div>
                {isSelected && (
                  <Check className="w-4 h-4 text-[#E53935] shrink-0 mt-0.5" />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
