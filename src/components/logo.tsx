import { cn } from '@/utils';

/** TwoFocus wordmark: two overlapping focus rings + name. */
export function Logo({ className, compact = false }: { className?: string; compact?: boolean }) {
  return (
    <div className={cn('flex items-center gap-2', className)}>
      <span
        aria-hidden="true"
        className="grid size-7 place-items-center rounded-lg bg-gradient-to-b from-indigo-600 to-blue-600 shadow-soft"
      >
        <svg
          viewBox="0 0 24 24"
          className="size-4.5 text-white"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
        >
          <circle cx="9.5" cy="12" r="5" />
          <circle cx="14.5" cy="12" r="5" />
        </svg>
      </span>
      {!compact && <span className="text-[15px] font-bold tracking-tight">TwoFocus</span>}
    </div>
  );
}
