import { convertCurrency, formatNotificationPrice, getEffectiveShareAmount } from '@/shared/lib/currency';
import { addDaysISO, parseISODate } from '@/shared/lib/dates';
import type { Currency, FxRatesCache, Subscription } from '@/shared/types/models';

function formatIcsDate(iso: string): string {
  const { year, month, day } = parseISODate(iso);
  return `${String(year).padStart(4, '0')}${String(month).padStart(2, '0')}${String(day).padStart(2, '0')}`;
}

function escapeIcsText(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
}

export function buildSubscriptionIcs(
  sub: Subscription,
  defaultDaysBefore: number,
  trialDaysBefore: number,
  defaultCurrency: Currency,
  fxCache: FxRatesCache,
  showUserShareOnly: boolean,
): string {
  const eventDate = sub.isTrial && sub.trialEndDate ? sub.trialEndDate : sub.nextRenewalDate;
  const leadDays = sub.reminderDaysBefore ?? (sub.isTrial ? trialDaysBefore : defaultDaysBefore);
  const shareOrig = getEffectiveShareAmount(sub.regularPrice, sub.splitBetween, showUserShareOnly);
  const shareDef = convertCurrency(shareOrig, sub.regularCurrency, defaultCurrency, fxCache);
  const priceLabel = formatNotificationPrice(shareDef, defaultCurrency, shareOrig, sub.regularCurrency);

  const summary = sub.isTrial
    ? `SubTrack: ${sub.name} trial ends — ${priceLabel}`
    : `SubTrack: ${sub.name} renewal — ${priceLabel}`;

  const descParts = [
    `Amount: ${priceLabel}`,
    `Cycle: ${sub.billingCycle}`,
    sub.paymentMethod ? `Payment: ${sub.paymentMethod}` : '',
    sub.cancelUrl ? `Cancel link: ${sub.cancelUrl}` : '',
    sub.notes ? `Notes: ${sub.notes}` : '',
  ].filter(Boolean);

  const dtStart = formatIcsDate(eventDate);
  const dtEnd = formatIcsDate(addDaysISO(eventDate, 1));
  const stamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//SubTrack//FreeAppStore//EN',
    'BEGIN:VEVENT',
    `UID:subtrack-${sub.id}-${dtStart}@subtrack.freeappstore.online`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${dtStart}`,
    `DTEND;VALUE=DATE:${dtEnd}`,
    `SUMMARY:${escapeIcsText(summary)}`,
    `DESCRIPTION:${escapeIcsText(descParts.join('\n'))}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeIcsText(summary)}`,
    `TRIGGER:-P${Math.max(0, leadDays)}D`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
}
