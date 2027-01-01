interface BrandLogoProps {
  variant?: 'icon' | 'lockup' | 'stacked';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

function RedScribbleMark({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      {/* Single continuous expressive red scribble forming a stylized C */}
      <path
        d="M47 16.5C40.5 8.5 23.5 9 15 19.5C6.5 30 9.5 47 22.5 52.5C35.5 58 51.5 49.5 53 38.5C54.2 29.8 45.2 24.8 36.2 26.8C27.5 28.8 23.5 36.2 27.5 41.2C31.2 45.8 40 45.2 46.8 40.5"
        stroke="#E53935"
        strokeWidth="4.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function BrandLogo({ variant = 'lockup', size = 'md', className = '' }: BrandLogoProps) {
  const markSizes = {
    sm: 'w-6 h-6',
    md: 'w-7 h-7',
    lg: 'w-11 h-11',
  };

  const wordSizes = {
    sm: 'text-[15px]',
    md: 'text-base',
    lg: 'text-xl',
  };

  if (variant === 'stacked') {
    return (
      <div className={`inline-flex flex-col items-center gap-2.5 select-none ${className}`}>
        <RedScribbleMark className="w-12 h-12" />
        <span className="font-semibold tracking-tight text-xl text-[#171717] dark:text-[#F5F5F5] whitespace-nowrap">
          CARL GPT
        </span>
      </div>
    );
  }

  return (
    <span className={`inline-flex items-center gap-2 shrink-0 select-none ${className}`}>
      <RedScribbleMark className={`${markSizes[size]} shrink-0`} />
      {variant === 'lockup' && (
        <span
          className={`${wordSizes[size]} font-semibold tracking-tight text-[#171717] dark:text-[#F5F5F5] whitespace-nowrap shrink-0`}
        >
          CARL GPT
        </span>
      )}
    </span>
  );
}
