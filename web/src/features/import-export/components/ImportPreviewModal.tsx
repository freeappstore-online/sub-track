import { Badge, Modal } from '@freeappstore/sdk/ui';
import { formatCurrency } from '@/shared/lib/currency';
import type { PriceHistoryEntry, ReminderConfig, Settings, Subscription } from '@/shared/types/models';

export interface ImportPreviewData {
  format: 'csv' | 'json';
  subscriptions: Subscription[];
  priceHistory: PriceHistoryEntry[];
  settings?: Settings;
  reminderConfig?: ReminderConfig;
  warnings: string[];
  errors: string[];
}

export interface ImportPreviewModalProps {
  preview: ImportPreviewData | null;
  onClose: () => void;
  onConfirm: (mode: 'merge' | 'replace') => void;
}

export function ImportPreviewModal({ preview, onClose, onConfirm }: ImportPreviewModalProps) {
  if (!preview) return null;

  return (
    <Modal
      open={Boolean(preview)}
      onClose={onClose}
      title={`Import ${preview.format.toUpperCase()} Preview`}
      maxWidth={520}
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="success">{preview.subscriptions.length} ready</Badge>
          {preview.warnings.length > 0 && (
            <Badge variant="warning">{preview.warnings.length} warnings</Badge>
          )}
          {preview.errors.length > 0 && (
            <Badge variant="danger">{preview.errors.length} skipped</Badge>
          )}
        </div>

        {preview.errors.length > 0 && (
          <div className="rounded-xl border border-danger bg-danger-soft/40 p-3 text-xs text-danger space-y-1">
            {preview.errors.slice(0, 5).map((e, idx) => (
              <div key={idx}>{e}</div>
            ))}
          </div>
        )}

        {preview.warnings.length > 0 && (
          <div className="rounded-xl border border-warning bg-warning-soft/40 p-3 text-xs text-ink space-y-1">
            {preview.warnings.slice(0, 5).map((w, idx) => (
              <div key={idx}>{w}</div>
            ))}
          </div>
        )}

        {preview.subscriptions.length > 0 && (
          <div className="max-h-48 overflow-y-auto rounded-xl border border-line divide-y divide-line">
            {preview.subscriptions.slice(0, 20).map((s) => (
              <div key={s.id} className="flex items-center justify-between px-3 py-2 text-xs">
                <span className="font-semibold text-ink truncate">{s.name}</span>
                <span className="text-muted tabular-nums">
                  {formatCurrency(s.regularPrice, s.regularCurrency)} / {s.billingCycle}
                </span>
              </div>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-line">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-xl border border-line bg-panel px-4 py-2 text-sm font-semibold text-ink cursor-pointer"
          >
            Cancel
          </button>
          {preview.subscriptions.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => onConfirm('merge')}
                className="min-h-[44px] rounded-xl bg-accent px-4 py-2 text-sm font-bold text-white hover:bg-accent-hover cursor-pointer"
              >
                Merge with Existing
              </button>
              <button
                type="button"
                onClick={() => onConfirm('replace')}
                className="min-h-[44px] rounded-xl border border-danger bg-danger-soft px-4 py-2 text-sm font-semibold text-danger cursor-pointer"
              >
                Replace All
              </button>
            </>
          )}
        </div>
      </div>
    </Modal>
  );
}
