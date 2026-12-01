import { useMemo, useState } from 'react';
import { CategoryIcon } from '@/shared/components/CategoryBadge';
import { POPULAR_SERVICES, type PopularService } from '@/shared/data/popular-services';
import { formatCurrency } from '@/shared/lib/currency';

export interface ServiceAutocompleteProps {
  value: string;
  onChange: (value: string) => void;
  onSelectService: (service: PopularService) => void;
  error?: string;
}

export function ServiceAutocomplete({
  value,
  onChange,
  onSelectService,
  error,
}: ServiceAutocompleteProps) {
  const [open, setOpen] = useState(false);

  const suggestions = useMemo(() => {
    const q = value.trim().toLowerCase();
    if (!q) return POPULAR_SERVICES.slice(0, 6);
    return POPULAR_SERVICES.filter((s) => s.name.toLowerCase().includes(q)).slice(0, 6);
  }, [value]);

  return (
    <div className="relative">
      <label htmlFor="sub-name" className="block text-xs font-semibold text-ink mb-1">
        Service or company name *
      </label>
      <input
        id="sub-name"
        data-autofocus
        type="text"
        value={value}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 160)}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
        }}
        placeholder="e.g. Netflix, Spotify, Bupa"
        className="w-full min-h-[44px] rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink placeholder:text-muted focus:border-accent focus:outline-none"
      />
      {error && <p className="mt-1 text-xs text-danger">{error}</p>}

      {open && suggestions.length > 0 && (
        <div
          role="listbox"
          aria-label="Popular service suggestions"
          className="absolute left-0 right-0 top-full z-20 mt-1 max-h-56 overflow-y-auto rounded-xl border border-line bg-popover shadow-lg"
        >
          {suggestions.map((svc) => (
            <button
              key={svc.slug}
              type="button"
              role="option"
              aria-selected={value.toLowerCase() === svc.name.toLowerCase()}
              onMouseDown={(e) => {
                e.preventDefault();
                onSelectService(svc);
                setOpen(false);
              }}
              className="flex w-full min-h-[44px] items-center justify-between gap-2 border-b border-line px-3 py-2 text-left text-sm text-ink last:border-b-0 hover:bg-accent-soft cursor-pointer"
            >
              <span className="flex items-center gap-2 min-w-0">
                <CategoryIcon category={svc.category} className="w-4 h-4 shrink-0 text-accent" />
                <span className="truncate font-medium">{svc.name}</span>
              </span>
              <span className="shrink-0 text-xs text-muted tabular-nums">
                {formatCurrency(svc.typicalPrice, svc.currency)}/{svc.billingCycle === 'yearly' ? 'yr' : svc.billingCycle === 'fortnightly' ? 'fn' : 'mo'}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
