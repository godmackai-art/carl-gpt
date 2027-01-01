import type { ReactNode } from 'react';
import { BrandLogo } from './BrandLogo';

export function WelcomeScreen({
  isGuest = false,
  composerSlot,
}: {
  onSelectPrompt?: (prompt: string) => void;
  onOpenImages?: () => void;
  isGuest?: boolean;
  composerSlot?: ReactNode;
}) {
  return (
    <div className="w-full max-w-2xl mx-auto flex flex-col items-center text-center space-y-6">
      <div className="space-y-4 flex flex-col items-center">
        <BrandLogo variant="icon" size="lg" />
        <div className="space-y-1.5">
          <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#171717] dark:text-white">
            What can I help with?
          </h2>
          <p className="text-sm text-[#737373] dark:text-neutral-400">
            {isGuest
              ? 'Ask a question right away — no account required.'
              : 'Ask anything, search the web, analyze files, write, code, or create.'}
          </p>
        </div>
      </div>

      {composerSlot && <div className="w-full">{composerSlot}</div>}
    </div>
  );
}
