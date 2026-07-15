import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

interface SiteListProps {
  label: string;
  description: string;
  sites: string[];
  onChange: (sites: string[]) => void;
}

/** Editable hostname list used for the blocker's black/whitelist. */
export function SiteList({ label, description, sites, onChange }: SiteListProps) {
  const [value, setValue] = useState('');

  const add = () => {
    const host = value
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, '')
      .replace(/\/.*$/, '');
    if (!host || sites.includes(host)) return;
    onChange([...sites, host]);
    setValue('');
  };

  return (
    <div>
      <h3 className="text-sm font-semibold">{label}</h3>
      <p className="text-xs text-muted-foreground">{description}</p>
      <form
        className="mt-2 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <Input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="example.com"
          aria-label={`Add site to ${label}`}
        />
        <Button size="icon" type="submit" variant="secondary" aria-label={`Add to ${label}`}>
          <Plus />
        </Button>
      </form>
      <ul className="mt-2 flex flex-wrap gap-1.5">
        {sites.map((site) => (
          <li
            key={site}
            className="flex items-center gap-1 rounded-full border bg-muted px-2.5 py-1 text-xs"
          >
            {site}
            <button
              type="button"
              className="cursor-pointer rounded-full p-0.5 hover:bg-border"
              aria-label={`Remove ${site}`}
              onClick={() => onChange(sites.filter((s) => s !== site))}
            >
              <X className="size-3" aria-hidden="true" />
            </button>
          </li>
        ))}
        {sites.length === 0 && (
          <li className="text-xs italic text-muted-foreground">No sites yet</li>
        )}
      </ul>
    </div>
  );
}
