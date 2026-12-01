import { isSupportedCurrency } from '@/shared/data/currencies';
import { CATEGORY_LIST } from '@/shared/data/popular-services';
import { convertCurrency } from '@/shared/lib/currency';
import { isValidISODate, todayLocalISO } from '@/shared/lib/dates';
import { generateId } from '@/shared/lib/id';
import type {
  BillingCycle,
  Currency,
  FxRatesCache,
  Subscription,
  SubscriptionCategory,
  SubscriptionStatus,
} from '@/shared/types/models';
import { containsFullCardNumber, isSafeHttpUrl } from '@/features/subscriptions/utils/validation';

const CSV_HEADERS = [
  'name',
  'category',
  'regularPrice',
  'regularCurrency',
  'defaultPrice',
  'defaultCurrency',
  'billingCycle',
  'customEvery',
  'customUnit',
  'startDate',
  'nextRenewalDate',
  'isTrial',
  'trialEndDate',
  'paymentMethod',
  'splitBetween',
  'sharedWith',
  'cancelUrl',
  'notes',
  'reminderEnabled',
  'reminderDaysBefore',
  'status',
] as const;

const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;

function escapeCsvCell(raw: string | number | boolean | null | undefined): string {
  let str = raw === null || raw === undefined ? '' : String(raw);
  // Neutralize spreadsheet formula injection on export
  if (FORMULA_PREFIX_RE.test(str) && !/^-?\d+(\.\d+)?$/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportSubscriptionsToCsv(subscriptions: Subscription[]): string {
  const rows = [CSV_HEADERS.join(',')];
  for (const s of subscriptions) {
    rows.push(
      [
        s.name,
        s.category,
        s.regularPrice,
        s.regularCurrency,
        s.defaultPrice,
        s.defaultCurrency,
        s.billingCycle,
        s.customInterval?.every ?? '',
        s.customInterval?.unit ?? '',
        s.startDate,
        s.nextRenewalDate,
        s.isTrial,
        s.trialEndDate ?? '',
        s.paymentMethod,
        s.splitBetween,
        (s.sharedWith ?? []).join('; '),
        s.cancelUrl ?? '',
        s.notes ?? '',
        s.reminderEnabled,
        s.reminderDaysBefore ?? '',
        s.status,
      ]
        .map(escapeCsvCell)
        .join(','),
    );
  }
  return rows.join('\r\n');
}

export function parseCsvRows(input: string): string[][] {
  const text = input.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i += 1;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else if (ch === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }

  return rows.filter((r) => r.some((v) => v.trim() !== ''));
}

export interface CsvImportResult {
  subscriptions: Subscription[];
  warnings: string[];
  errors: string[];
}

const VALID_CYCLES: BillingCycle[] = ['weekly', 'fortnightly', 'monthly', 'quarterly', 'yearly', 'custom'];
const VALID_STATUSES: SubscriptionStatus[] = ['active', 'paused', 'cancelled'];
const VALID_CUSTOM_UNITS = new Set(['days', 'weeks', 'months', 'years']);

export function importSubscriptionsFromCsv(
  csvText: string,
  defaultCurrency: Currency,
  fxCache: FxRatesCache,
): CsvImportResult {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) {
    return {
      subscriptions: [],
      warnings: [],
      errors: ['CSV must include a header row and at least one subscription row.'],
    };
  }

  const headers = rows[0].map((h) => h.trim().toLowerCase());
  const idx = (names: string[]): number => {
    for (const n of names) {
      const i = headers.indexOf(n.toLowerCase());
      if (i !== -1) return i;
    }
    return -1;
  };

  const nameIdx = idx(['name', 'service', 'company']);
  const priceIdx = idx(['regularprice', 'price', 'amount', 'cost']);
  if (nameIdx === -1 || priceIdx === -1) {
    return {
      subscriptions: [],
      warnings: [],
      errors: ['Missing required CSV columns: "name" and "regularPrice" (or "price").'],
    };
  }

  const get = (r: string[], names: string[]): string => {
    const i = idx(names);
    return i >= 0 && i < r.length ? r[i].trim() : '';
  };

  const subscriptions: Subscription[] = [];
  const warnings: string[] = [];
  const errors: string[] = [];
  const today = todayLocalISO();
  const nowIso = new Date().toISOString();

  for (let rowNum = 1; rowNum < rows.length; rowNum += 1) {
    const r = rows[rowNum];
    const name = get(r, ['name', 'service', 'company']);
    if (!name) {
      errors.push(`Row ${rowNum + 1}: missing service name.`);
      continue;
    }

    const rawPrice = Number(get(r, ['regularprice', 'price', 'amount', 'cost']).replace(/[^0-9.-]/g, ''));
    if (!Number.isFinite(rawPrice) || rawPrice < 0) {
      errors.push(`Row ${rowNum + 1} (${name}): invalid price.`);
      continue;
    }

    const rawCurr = get(r, ['regularcurrency', 'currency']).toUpperCase();
    const regularCurrency: Currency = isSupportedCurrency(rawCurr) ? rawCurr : defaultCurrency;
    if (rawCurr && !isSupportedCurrency(rawCurr)) {
      warnings.push(`Row ${rowNum + 1} (${name}): unsupported currency "${rawCurr}", defaulted to ${defaultCurrency}.`);
    }

    const rawCat = get(r, ['category']).toLowerCase() as SubscriptionCategory;
    const category: SubscriptionCategory = CATEGORY_LIST.includes(rawCat) ? rawCat : 'other';

    const rawCycle = get(r, ['billingcycle', 'cycle']).toLowerCase() as BillingCycle;
    const billingCycle: BillingCycle = VALID_CYCLES.includes(rawCycle) ? rawCycle : 'monthly';

    const customEveryNum = Number(get(r, ['customevery']));
    const customUnitRaw = get(r, ['customunit']).toLowerCase();
    const customInterval =
      billingCycle === 'custom'
        ? {
            every: Number.isInteger(customEveryNum) && customEveryNum >= 1 ? customEveryNum : 1,
            unit: (VALID_CUSTOM_UNITS.has(customUnitRaw) ? customUnitRaw : 'months') as
              | 'days'
              | 'weeks'
              | 'months'
              | 'years',
          }
        : undefined;

    const rawStart = get(r, ['startdate']);
    const startDate = isValidISODate(rawStart) ? rawStart : today;
    const rawRenewal = get(r, ['nextrenewaldate', 'renewaldate']);
    const nextRenewalDate = isValidISODate(rawRenewal) ? rawRenewal : startDate;

    const isTrial = get(r, ['istrial']).toLowerCase() === 'true';
    const rawTrialEnd = get(r, ['trialenddate']);
    const trialEndDate = isTrial && isValidISODate(rawTrialEnd) ? rawTrialEnd : null;

    let paymentMethod = get(r, ['paymentmethod']);
    if (containsFullCardNumber(paymentMethod)) {
      paymentMethod = '';
      warnings.push(`Row ${rowNum + 1} (${name}): stripped full card number from paymentMethod.`);
    }

    const splitRaw = Number(get(r, ['splitbetween']));
    const splitBetween = Number.isInteger(splitRaw) && splitRaw >= 1 && splitRaw <= 20 ? splitRaw : 1;
    const sharedWithRaw = get(r, ['sharedwith']);
    const sharedWith = sharedWithRaw
      ? sharedWithRaw
          .split(';')
          .map((s) => s.trim())
          .filter(Boolean)
      : undefined;

    const rawCancelUrl = get(r, ['cancelurl']);
    const cancelUrl = rawCancelUrl && isSafeHttpUrl(rawCancelUrl) ? rawCancelUrl : undefined;
    const notes = get(r, ['notes']) || undefined;
    const reminderEnabled = get(r, ['reminderenabled']).toLowerCase() !== 'false';
    const remDaysRaw = get(r, ['reminderdaysbefore']);
    const reminderDaysBefore =
      remDaysRaw !== '' && Number.isInteger(Number(remDaysRaw)) ? Number(remDaysRaw) : null;
    const rawStatus = get(r, ['status']).toLowerCase() as SubscriptionStatus;
    const status: SubscriptionStatus = VALID_STATUSES.includes(rawStatus) ? rawStatus : 'active';

    const defaultPrice = convertCurrency(rawPrice, regularCurrency, defaultCurrency, fxCache);

    subscriptions.push({
      id: generateId(),
      name: name.slice(0, 80),
      category,
      regularPrice: rawPrice,
      regularCurrency,
      defaultPrice,
      defaultCurrency,
      billingCycle,
      customInterval,
      startDate,
      nextRenewalDate,
      isNextRenewalManual: isValidISODate(rawRenewal),
      isTrial,
      trialEndDate,
      paymentMethod: paymentMethod.slice(0, 40),
      splitBetween,
      sharedWith,
      cancelUrl,
      notes: notes?.slice(0, 500),
      reminderEnabled,
      reminderDaysBefore,
      status,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
  }

  return { subscriptions, warnings, errors };
}
