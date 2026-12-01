import { Card } from '@freeappstore/sdk/ui';
import { Download, Upload } from 'lucide-react';
import { useRef, useState, type ChangeEvent } from 'react';
import { useSubTrackStore } from '@/app/store';
import { useAppToast } from '@/shared/hooks/useAppToast';
import {
  ImportPreviewModal,
  type ImportPreviewData,
} from '@/features/import-export/components/ImportPreviewModal';
import {
  exportSubscriptionsToCsv,
  importSubscriptionsFromCsv,
} from '@/features/import-export/lib/csv-codec';
import {
  CURRENT_SCHEMA_VERSION,
  exportSnapshotToJson,
  migrateAndValidateJsonSnapshot,
} from '@/features/import-export/lib/json-codec';
import { todayLocalISO } from '@/shared/lib/dates';

function triggerDownload(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function ImportExportPanel() {
  const subscriptions = useSubTrackStore((s) => s.subscriptions);
  const priceHistory = useSubTrackStore((s) => s.priceHistory);
  const settings = useSubTrackStore((s) => s.settings);
  const reminderConfig = useSubTrackStore((s) => s.reminderConfig);
  const importSubscriptions = useSubTrackStore((s) => s.importSubscriptions);
  const toast = useAppToast();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [preview, setPreview] = useState<ImportPreviewData | null>(null);

  const handleExportCsv = () => {
    const csv = exportSubscriptionsToCsv(subscriptions);
    triggerDownload(`subtrack-${todayLocalISO()}.csv`, `\uFEFF${csv}`, 'text/csv;charset=utf-8');
    toast.show('CSV exported', { variant: 'success' });
  };

  const handleExportJson = () => {
    const json = exportSnapshotToJson({
      app: 'subtrack',
      schemaVersion: CURRENT_SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      subscriptions,
      priceHistory,
      settings,
      reminderConfig,
    });
    triggerDownload(`subtrack-backup-${todayLocalISO()}.json`, json, 'application/json');
    toast.show('JSON backup exported', { variant: 'success' });
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const text = await file.text();
    const isJson = file.name.toLowerCase().endsWith('.json') || text.trim().startsWith('{');

    if (isJson) {
      const res = migrateAndValidateJsonSnapshot(text, settings, reminderConfig);
      setPreview({
        format: 'json',
        subscriptions: res.snapshot?.subscriptions ?? [],
        priceHistory: res.snapshot?.priceHistory ?? [],
        settings: res.snapshot?.settings,
        reminderConfig: res.snapshot?.reminderConfig,
        warnings: res.warnings,
        errors: res.errors,
      });
    } else {
      const res = importSubscriptionsFromCsv(text, settings.defaultCurrency, settings.fxRatesCache);
      setPreview({
        format: 'csv',
        subscriptions: res.subscriptions,
        priceHistory: [],
        warnings: res.warnings,
        errors: res.errors,
      });
    }
  };

  const handleConfirmImport = async (mode: 'merge' | 'replace') => {
    if (!preview) return;
    await importSubscriptions(
      preview.subscriptions,
      preview.priceHistory,
      mode,
      preview.settings,
      preview.reminderConfig,
    );
    toast.show(
      `Imported ${preview.subscriptions.length} subscription${preview.subscriptions.length === 1 ? '' : 's'}`,
      { variant: 'success' },
    );
    setPreview(null);
  };

  return (
    <Card className="rounded-[1.25rem] space-y-3">
      <div>
        <h2 className="text-base font-bold text-ink-strong">Import &amp; Export</h2>
        <p className="text-xs text-muted mt-0.5">
          Back up or move your subscriptions anytime using a spreadsheet (CSV) or full backup file (JSON).
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-line bg-paper px-3.5 py-2 text-sm font-semibold text-ink hover:bg-paper-deep cursor-pointer"
        >
          <Download className="w-4 h-4" aria-hidden="true" />
          Export CSV
        </button>
        <button
          type="button"
          onClick={handleExportJson}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-line bg-paper px-3.5 py-2 text-sm font-semibold text-ink hover:bg-paper-deep cursor-pointer"
        >
          <Download className="w-4 h-4" aria-hidden="true" />
          Export Backup (JSON)
        </button>
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-accent px-3.5 py-2 text-sm font-bold text-white hover:bg-accent-hover cursor-pointer"
        >
          <Upload className="w-4 h-4" aria-hidden="true" />
          Import CSV / JSON
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,.json,text/csv,application/json"
          onChange={handleFileChange}
          className="hidden"
        />
      </div>

      <ImportPreviewModal
        preview={preview}
        onClose={() => setPreview(null)}
        onConfirm={handleConfirmImport}
      />
    </Card>
  );
}
