import { Modal } from '@freeappstore/sdk/ui';
import { Copy, RotateCcw } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useSubTrackStore } from '@/app/store';
import { ServiceAutocomplete } from '@/features/subscriptions/components/ServiceAutocomplete';
import { calculateNextRenewalDate } from '@/features/subscriptions/utils/renewal-calc';
import {
  type FormErrors,
  type SubscriptionFormValues,
  validateSubscriptionForm,
} from '@/features/subscriptions/utils/validation';
import { CURRENCY_LIST } from '@/shared/data/currencies';
import { CATEGORY_LABELS, CATEGORY_LIST, type PopularService } from '@/shared/data/popular-services';
import { useAppToast } from '@/shared/hooks/useAppToast';
import { convertCurrency, formatCurrency } from '@/shared/lib/currency';
import { addDaysISO, isValidISODate, todayLocalISO } from '@/shared/lib/dates';
import type {
  BillingCycle,
  Currency,
  CustomBillingInterval,
  Subscription,
  SubscriptionCategory,
  SubscriptionStatus,
} from '@/shared/types/models';

export type SubscriptionFormInitial = Omit<Subscription, 'id'> & { id?: string };

export interface SubscriptionFormModalProps {
  open: boolean;
  initialSubscription?: Subscription | SubscriptionFormInitial | null;
  onClose: () => void;
  onSaved?: (sub: Subscription) => void;
}

function toFormValues(
  sub: Subscription | SubscriptionFormInitial | null | undefined,
  defaultCurrency: Currency,
): SubscriptionFormValues {
  const today = todayLocalISO();
  if (!sub) {
    return {
      name: '',
      category: 'streaming',
      regularPrice: '',
      regularCurrency: defaultCurrency,
      billingCycle: 'monthly',
      customEvery: '2',
      customUnit: 'months',
      startDate: today,
      nextRenewalDate: calculateNextRenewalDate({
        startDate: today,
        billingCycle: 'monthly',
        isTrial: false,
        trialEndDate: null,
        referenceDate: today,
      }),
      isNextRenewalManual: false,
      isTrial: false,
      trialEndDate: addDaysISO(today, 7),
      paymentMethod: '',
      splitBetween: '1',
      sharedWithText: '',
      cancelUrl: '',
      notes: '',
      reminderEnabled: true,
      reminderDaysBefore: '',
      status: 'active',
    };
  }

  return {
    name: sub.name,
    serviceSlug: sub.serviceSlug,
    overlapGroup: sub.overlapGroup,
    category: sub.category,
    regularPrice: String(sub.regularPrice),
    regularCurrency: sub.regularCurrency,
    billingCycle: sub.billingCycle,
    customEvery: String(sub.customInterval?.every ?? 2),
    customUnit: sub.customInterval?.unit ?? 'months',
    startDate: sub.startDate,
    nextRenewalDate: sub.nextRenewalDate,
    isNextRenewalManual: sub.isNextRenewalManual,
    isTrial: sub.isTrial,
    trialEndDate: sub.trialEndDate ?? addDaysISO(sub.startDate, 7),
    paymentMethod: sub.paymentMethod,
    splitBetween: String(sub.splitBetween),
    sharedWithText: (sub.sharedWith ?? []).join(', '),
    cancelUrl: sub.cancelUrl ?? '',
    notes: sub.notes ?? '',
    reminderEnabled: sub.reminderEnabled,
    reminderDaysBefore: sub.reminderDaysBefore !== null ? String(sub.reminderDaysBefore) : '',
    status: sub.status,
  };
}

export function SubscriptionFormModal({
  open,
  initialSubscription,
  onClose,
  onSaved,
}: SubscriptionFormModalProps) {
  const settings = useSubTrackStore((s) => s.settings);
  const reminderConfig = useSubTrackStore((s) => s.reminderConfig);
  const upsertSubscription = useSubTrackStore((s) => s.upsertSubscription);
  const duplicateSubscription = useSubTrackStore((s) => s.duplicateSubscription);
  const toast = useAppToast();

  const [editingId, setEditingId] = useState<string | undefined>(initialSubscription?.id);
  const [values, setValues] = useState<SubscriptionFormValues>(() =>
    toFormValues(initialSubscription, settings.defaultCurrency),
  );
  const [errors, setErrors] = useState<FormErrors>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setEditingId(initialSubscription?.id);
      setValues(toFormValues(initialSubscription, settings.defaultCurrency));
      setErrors({});
    }
  }, [open, initialSubscription, settings.defaultCurrency]);

  const recomputeNextRenewal = (next: SubscriptionFormValues): SubscriptionFormValues => {
    if (next.isNextRenewalManual || !isValidISODate(next.startDate)) return next;
    const customInterval: CustomBillingInterval | undefined =
      next.billingCycle === 'custom'
        ? { every: Math.max(1, Number(next.customEvery) || 1), unit: next.customUnit }
        : undefined;
    return {
      ...next,
      nextRenewalDate: calculateNextRenewalDate({
        startDate: next.startDate,
        billingCycle: next.billingCycle,
        customInterval,
        isTrial: next.isTrial,
        trialEndDate: next.isTrial && isValidISODate(next.trialEndDate) ? next.trialEndDate : null,
      }),
    };
  };

  const patchValues = (patch: Partial<SubscriptionFormValues>, recalc = true) => {
    setValues((prev) => {
      const merged = { ...prev, ...patch };
      return recalc ? recomputeNextRenewal(merged) : merged;
    });
  };

  const handleSelectPopular = (svc: PopularService) => {
    patchValues({
      name: svc.name,
      serviceSlug: svc.slug,
      overlapGroup: svc.overlapGroup,
      category: svc.category,
      regularPrice: String(svc.typicalPrice),
      regularCurrency: svc.currency,
      billingCycle: svc.billingCycle,
      cancelUrl: svc.cancelUrl ?? values.cancelUrl,
    });
  };

  const handleDuplicate = () => {
    if (!editingId) return;
    const copy = duplicateSubscription(editingId);
    if (!copy) return;
    setEditingId(undefined);
    setValues(toFormValues(copy, settings.defaultCurrency));
    toast.show('Duplicated into a new draft — review and save.', { variant: 'info' });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const nextErrors = validateSubscriptionForm(values);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSaving(true);
    try {
      const sharedWith = values.sharedWithText
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean);

      const result = await upsertSubscription({
        id: editingId,
        name: values.name.trim(),
        serviceSlug: values.serviceSlug,
        overlapGroup: values.overlapGroup,
        category: values.category,
        regularPrice: Number(values.regularPrice),
        regularCurrency: values.regularCurrency,
        billingCycle: values.billingCycle,
        customInterval:
          values.billingCycle === 'custom'
            ? { every: Number(values.customEvery), unit: values.customUnit }
            : undefined,
        startDate: values.startDate,
        nextRenewalDate: values.nextRenewalDate,
        isNextRenewalManual: values.isNextRenewalManual,
        isTrial: values.isTrial,
        trialEndDate: values.isTrial ? values.trialEndDate : null,
        paymentMethod: values.paymentMethod.trim(),
        splitBetween: Number(values.splitBetween),
        sharedWith: sharedWith.length > 0 ? sharedWith : undefined,
        cancelUrl: values.cancelUrl.trim() || undefined,
        notes: values.notes.trim() || undefined,
        reminderEnabled: values.reminderEnabled,
        reminderDaysBefore:
          values.reminderEnabled && values.reminderDaysBefore.trim() !== ''
            ? Number(values.reminderDaysBefore)
            : null,
        status: values.status,
      });

      toast.show(
        result.priceChanged
          ? 'Subscription saved & price change logged'
          : editingId
            ? 'Subscription updated'
            : 'Subscription added',
        { variant: 'success' },
      );
      onSaved?.(result.subscription);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const numericPrice = Number(values.regularPrice);
  const convertedPreview =
    Number.isFinite(numericPrice) && numericPrice >= 0 && values.regularCurrency !== settings.defaultCurrency
      ? formatCurrency(
          convertCurrency(numericPrice, values.regularCurrency, settings.defaultCurrency, settings.fxRatesCache),
          settings.defaultCurrency,
        )
      : null;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingId ? `Edit ${initialSubscription?.name ?? 'Subscription'}` : 'Add Subscription'}
      maxWidth={560}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <ServiceAutocomplete
          value={values.name}
          onChange={(name) => patchValues({ name, serviceSlug: undefined }, false)}
          onSelectService={handleSelectPopular}
          error={errors.name}
        />

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="sub-category" className="block text-xs font-semibold text-ink mb-1">
              Category
            </label>
            <select
              id="sub-category"
              value={values.category}
              onChange={(e) => patchValues({ category: e.target.value as SubscriptionCategory }, false)}
              className="w-full min-h-[44px] rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
            >
              {CATEGORY_LIST.map((cat) => (
                <option key={cat} value={cat}>
                  {CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="sub-status" className="block text-xs font-semibold text-ink mb-1">
              Status
            </label>
            <select
              id="sub-status"
              value={values.status}
              onChange={(e) => patchValues({ status: e.target.value as SubscriptionStatus }, false)}
              className="w-full min-h-[44px] rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
            >
              <option value="active">Active</option>
              <option value="paused">Paused</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="sub-price" className="block text-xs font-semibold text-ink mb-1">
              Regular Price *
            </label>
            <input
              id="sub-price"
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0"
              value={values.regularPrice}
              onChange={(e) => patchValues({ regularPrice: e.target.value }, false)}
              placeholder="18.99"
              className="w-full min-h-[44px] rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink tabular-nums focus:border-accent focus:outline-none"
            />
            {errors.regularPrice && <p className="mt-1 text-xs text-danger">{errors.regularPrice}</p>}
          </div>

          <div>
            <label htmlFor="sub-currency" className="block text-xs font-semibold text-ink mb-1">
              Original Currency
            </label>
            <select
              id="sub-currency"
              value={values.regularCurrency}
              onChange={(e) => patchValues({ regularCurrency: e.target.value as Currency }, false)}
              className="w-full min-h-[44px] rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
            >
              {CURRENCY_LIST.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} — {c.symbol.trim()}
                </option>
              ))}
            </select>
            {convertedPreview && (
              <p className="mt-1 text-xs text-muted tabular-nums">
                ≈ {convertedPreview} ({settings.defaultCurrency} default)
              </p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="sub-cycle" className="block text-xs font-semibold text-ink mb-1">
              Billing Cycle
            </label>
            <select
              id="sub-cycle"
              value={values.billingCycle}
              onChange={(e) => patchValues({ billingCycle: e.target.value as BillingCycle })}
              className="w-full min-h-[44px] rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
            >
              <option value="weekly">Weekly</option>
              <option value="fortnightly">Fortnightly</option>
              <option value="monthly">Monthly</option>
              <option value="quarterly">Quarterly</option>
              <option value="yearly">Yearly</option>
              <option value="custom">Custom interval</option>
            </select>
          </div>

          {values.billingCycle === 'custom' && (
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="sub-custom-every" className="block text-xs font-semibold text-ink mb-1">
                  Every
                </label>
                <input
                  id="sub-custom-every"
                  type="number"
                  min="1"
                  max="365"
                  value={values.customEvery}
                  onChange={(e) => patchValues({ customEvery: e.target.value })}
                  className="w-full min-h-[44px] rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink tabular-nums focus:border-accent focus:outline-none"
                />
                {errors.customEvery && <p className="mt-1 text-xs text-danger">{errors.customEvery}</p>}
              </div>
              <div>
                <label htmlFor="sub-custom-unit" className="block text-xs font-semibold text-ink mb-1">
                  Unit
                </label>
                <select
                  id="sub-custom-unit"
                  value={values.customUnit}
                  onChange={(e) =>
                    patchValues({ customUnit: e.target.value as CustomBillingInterval['unit'] })
                  }
                  className="w-full min-h-[44px] rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
                >
                  <option value="days">Days</option>
                  <option value="weeks">Weeks</option>
                  <option value="months">Months</option>
                  <option value="years">Years</option>
                </select>
              </div>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="sub-start" className="block text-xs font-semibold text-ink mb-1">
              Start Date
            </label>
            <input
              id="sub-start"
              type="date"
              value={values.startDate}
              onChange={(e) => patchValues({ startDate: e.target.value })}
              className="w-full min-h-[44px] rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
            />
            {errors.startDate && <p className="mt-1 text-xs text-danger">{errors.startDate}</p>}
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="sub-renewal" className="text-xs font-semibold text-ink">
                Next Renewal Date
              </label>
              {values.isNextRenewalManual && (
                <button
                  type="button"
                  onClick={() => patchValues({ isNextRenewalManual: false }, true)}
                  className="inline-flex items-center gap-1 text-xs text-accent hover:underline cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" aria-hidden="true" />
                  Auto
                </button>
              )}
            </div>
            <input
              id="sub-renewal"
              type="date"
              value={values.nextRenewalDate}
              onChange={(e) =>
                patchValues({ nextRenewalDate: e.target.value, isNextRenewalManual: true }, false)
              }
              className="w-full min-h-[44px] rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
            />
            {errors.nextRenewalDate && (
              <p className="mt-1 text-xs text-danger">{errors.nextRenewalDate}</p>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-line bg-paper-deep p-3 space-y-3">
          <label className="flex items-center justify-between gap-3 cursor-pointer min-h-[36px]">
            <span className="text-sm font-semibold text-ink">Currently on a free trial</span>
            <input
              type="checkbox"
              checked={values.isTrial}
              onChange={(e) => {
                const checked = e.target.checked;
                const safeStart = isValidISODate(values.startDate)
                  ? values.startDate
                  : todayLocalISO();
                const nextTrialEnd =
                  checked && (!isValidISODate(values.trialEndDate) || values.trialEndDate < safeStart)
                    ? addDaysISO(safeStart, 7)
                    : values.trialEndDate;
                patchValues({ isTrial: checked, trialEndDate: nextTrialEnd });
              }}
              className="h-5 w-5 accent-accent"
            />
          </label>

          {values.isTrial && (
            <div>
              <label htmlFor="sub-trial-end" className="block text-xs font-semibold text-ink mb-1">
                Trial End Date
              </label>
              <input
                id="sub-trial-end"
                type="date"
                value={values.trialEndDate}
                onChange={(e) => patchValues({ trialEndDate: e.target.value })}
                className="w-full min-h-[44px] rounded-xl border border-line bg-panel px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
              />
              {errors.trialEndDate && (
                <p className="mt-1 text-xs text-danger">{errors.trialEndDate}</p>
              )}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="sub-payment" className="block text-xs font-semibold text-ink mb-1">
              Payment Method Label
            </label>
            <input
              id="sub-payment"
              type="text"
              value={values.paymentMethod}
              onChange={(e) => patchValues({ paymentMethod: e.target.value }, false)}
              placeholder="e.g. CBA Visa, Apple Pay"
              className="w-full min-h-[44px] rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink placeholder:text-muted focus:border-accent focus:outline-none"
            />
            {errors.paymentMethod && (
              <p className="mt-1 text-xs text-danger">{errors.paymentMethod}</p>
            )}
          </div>

          <div>
            <label htmlFor="sub-split" className="block text-xs font-semibold text-ink mb-1">
              Split Between (People)
            </label>
            <input
              id="sub-split"
              type="number"
              min="1"
              max="20"
              value={values.splitBetween}
              onChange={(e) => patchValues({ splitBetween: e.target.value }, false)}
              className="w-full min-h-[44px] rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink tabular-nums focus:border-accent focus:outline-none"
            />
            {errors.splitBetween && (
              <p className="mt-1 text-xs text-danger">{errors.splitBetween}</p>
            )}
          </div>
        </div>

        {Number(values.splitBetween) > 1 && (
          <div>
            <label htmlFor="sub-shared-with" className="block text-xs font-semibold text-ink mb-1">
              Shared With (comma-separated names)
            </label>
            <input
              id="sub-shared-with"
              type="text"
              value={values.sharedWithText}
              onChange={(e) => patchValues({ sharedWithText: e.target.value }, false)}
              placeholder="e.g. Alex, Sam"
              className="w-full min-h-[44px] rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink placeholder:text-muted focus:border-accent focus:outline-none"
            />
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="sub-cancel" className="block text-xs font-semibold text-ink mb-1">
              Cancellation Link
            </label>
            <input
              id="sub-cancel"
              type="url"
              inputMode="url"
              value={values.cancelUrl}
              onChange={(e) => patchValues({ cancelUrl: e.target.value }, false)}
              placeholder="https://..."
              className="w-full min-h-[44px] rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink placeholder:text-muted focus:border-accent focus:outline-none"
            />
            {errors.cancelUrl && <p className="mt-1 text-xs text-danger">{errors.cancelUrl}</p>}
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="sub-reminder-days" className="text-xs font-semibold text-ink">
                Remind Days Before
              </label>
              <label className="inline-flex items-center gap-1.5 text-xs text-muted cursor-pointer">
                <input
                  type="checkbox"
                  checked={values.reminderEnabled}
                  onChange={(e) => patchValues({ reminderEnabled: e.target.checked }, false)}
                  className="accent-accent"
                />
                Enabled
              </label>
            </div>
            <input
              id="sub-reminder-days"
              type="number"
              min="0"
              max="60"
              disabled={!values.reminderEnabled}
              value={values.reminderDaysBefore}
              onChange={(e) => patchValues({ reminderDaysBefore: e.target.value }, false)}
              placeholder={`Default (${values.isTrial ? reminderConfig.trialDaysBefore : reminderConfig.defaultDaysBefore}d)`}
              className="w-full min-h-[44px] rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink tabular-nums disabled:opacity-50 focus:border-accent focus:outline-none"
            />
            {errors.reminderDaysBefore && (
              <p className="mt-1 text-xs text-danger">{errors.reminderDaysBefore}</p>
            )}
          </div>
        </div>

        <div>
          <label htmlFor="sub-notes" className="block text-xs font-semibold text-ink mb-1">
            Notes
          </label>
          <textarea
            id="sub-notes"
            rows={2}
            value={values.notes}
            onChange={(e) => patchValues({ notes: e.target.value }, false)}
            placeholder="Plan tier, retention offer notes, or cancellation steps..."
            className="w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink placeholder:text-muted focus:border-accent focus:outline-none"
          />
          {errors.notes && <p className="mt-1 text-xs text-danger">{errors.notes}</p>}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-line">
          {editingId ? (
            <button
              type="button"
              onClick={handleDuplicate}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-line bg-panel px-3 py-2 text-sm font-semibold text-ink hover:bg-paper-deep cursor-pointer"
            >
              <Copy className="w-4 h-4" aria-hidden="true" />
              Duplicate
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-xl border border-line bg-panel px-4 py-2 text-sm font-semibold text-ink hover:bg-paper-deep cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] rounded-xl bg-accent px-5 py-2 text-sm font-bold text-white hover:bg-accent-hover disabled:opacity-60 cursor-pointer"
            >
              {saving ? 'Saving…' : editingId ? 'Save Changes' : 'Add Subscription'}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
