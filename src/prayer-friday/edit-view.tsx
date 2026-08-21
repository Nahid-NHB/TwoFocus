import type { PrayerTimes } from '@/lib/types';

export function EditView({
  initial,
  onCancel,
  onSave,
}: {
  initial: PrayerTimes;
  onCancel: () => void;
  onSave: (t: PrayerTimes) => void;
}) {
  return (
    <div>
      <h1 className="text-lg font-semibold">Edit Prayer Times</h1>
      <p className="mt-1 text-sm text-muted-foreground">Coming in next task…</p>
      <div className="mt-5 flex justify-end gap-2">
        <button
          className="inline-flex h-9 items-center justify-center rounded-xl border bg-transparent px-4 text-sm font-medium hover:bg-muted"
          onClick={onCancel}
        >
          Cancel
        </button>
      </div>
      <button className="sr-only" onClick={() => onSave(initial)}>
        save
      </button>
    </div>
  );
}
