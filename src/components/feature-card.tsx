import type { ReactNode } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/utils';

interface FeatureCardProps {
  icon: ReactNode;
  title: string;
  description: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  shortcut?: string;
  children?: ReactNode;
  className?: string;
}

/**
 * Dashboard card for one accessibility feature: icon, title,
 * description, animated toggle, optional shortcut hint, and optional
 * expanded controls (sliders etc.) shown while enabled.
 */
export function FeatureCard({
  icon,
  title,
  description,
  checked,
  onCheckedChange,
  shortcut,
  children,
  className,
}: FeatureCardProps) {
  const reduceMotion = useReducedMotion();
  const id = `feature-${title.replace(/\s+/g, '-').toLowerCase()}`;
  return (
    <motion.div
      layout={!reduceMotion}
      initial={false}
      className={cn(
        'group rounded-2xl border bg-card p-3.5 shadow-soft transition-colors',
        checked && 'border-primary/40 bg-accent/40',
        className,
      )}
    >
      <div className="flex items-start gap-3">
        <div
          aria-hidden="true"
          className={cn(
            'grid size-9 shrink-0 place-items-center rounded-xl transition-colors [&_svg]:size-4.5',
            checked ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground',
          )}
        >
          {icon}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <label htmlFor={id} className="cursor-pointer text-sm font-semibold leading-tight">
              {title}
            </label>
            {shortcut ? (
              <kbd className="rounded-md border bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                {shortcut}
              </kbd>
            ) : null}
          </div>
          <p className="mt-0.5 text-xs leading-snug text-muted-foreground">{description}</p>
        </div>
        <Switch id={id} checked={checked} onCheckedChange={onCheckedChange} aria-label={title} />
      </div>
      {checked && children ? (
        <motion.div
          initial={reduceMotion ? false : { opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          className="overflow-hidden"
        >
          <div className="mt-3 border-t pt-3">{children}</div>
        </motion.div>
      ) : null}
    </motion.div>
  );
}
