import { isSupportedCurrency } from '@/shared/data/currencies';
import { isValidISODate } from '@/shared/lib/dates';
import type {
  BillingCycle,
  Currency,
  CustomBillingInterval,
  SubscriptionCategory,
  SubscriptionStatus,
} from '@/shared/types/models';

export interface SubscriptionFormValues {
  name: string;
  serviceSlug?: string;
  overlapGroup?: string;
  category: SubscriptionCategory;
  regularPrice: string;
  regularCurrency: Currency;
  billingCycle: BillingCycle;
  customEvery: string;
  customUnit: CustomBillingInterval['unit'];
  startDate: string;
  nextRenewalDate: string;
  isNextRenewalManual: boolean;
  isTrial: boolean;
  trialEndDate: string;
  paymentMethod: string;
  splitBetween: string;
  sharedWithText: string;
  cancelUrl: string;
  notes: string;
  reminderEnabled: boolean;
  reminderDaysBefore: string;
  status: SubscriptionStatus;
}

export type FormErrors = Partial<Record<keyof SubscriptionFormValues, string>>;

const CARD_DIGITS_RE = /(?:\d[\s-]*){13,19}/;

export function containsFullCardNumber(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (!CARD_DIGITS_RE.test(trimmed)) return false;
  const digitsOnly = trimmed.replace(/\D/g, '');
  return digitsOnly.length >= 13 && digitsOnly.length <= 19;
}

export function isSafeHttpUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function validateSubscriptionForm(values: SubscriptionFormValues): FormErrors {
  const errors: FormErrors = {};

  const name = values.name.trim();
  if (!name) {
    errors.name = 'Service name is required.';
  } else if (name.length > 80) {
    errors.name = 'Keep the service name under 80 characters.';
  }

  const priceNum = Number(values.regularPrice);
  if (values.regularPrice.trim() === '' || !Number.isFinite(priceNum)) {
    errors.regularPrice = 'Enter a valid numeric price.';
  } else if (priceNum < 0 || priceNum > 999_999.99) {
    errors.regularPrice = 'Price must be between 0 and 999,999.99.';
  }

  if (!isSupportedCurrency(values.regularCurrency)) {
    errors.regularCurrency = 'Select a supported currency.';
  }

  if (values.billingCycle === 'custom') {
    const everyNum = Number(values.customEvery);
    if (!Number.isInteger(everyNum) || everyNum < 1 || everyNum > 365) {
      errors.customEvery = 'Enter a whole number between 1 and 365.';
    }
  }

  if (!isValidISODate(values.startDate)) {
    errors.startDate = 'Enter a valid start date.';
  }

  if (!isValidISODate(values.nextRenewalDate)) {
    errors.nextRenewalDate = 'Enter a valid renewal date.';
  } else if (isValidISODate(values.startDate) && values.nextRenewalDate < values.startDate) {
    errors.nextRenewalDate = 'Next renewal cannot be before start date.';
  }

  if (values.isTrial) {
    if (!isValidISODate(values.trialEndDate)) {
      errors.trialEndDate = 'Enter a valid trial end date.';
    } else if (isValidISODate(values.startDate) && values.trialEndDate < values.startDate) {
      errors.trialEndDate = 'Trial end date cannot be before start date.';
    }
  }

  if (values.paymentMethod.length > 40) {
    errors.paymentMethod = 'Payment label must be 40 characters or fewer.';
  } else if (containsFullCardNumber(values.paymentMethod)) {
    errors.paymentMethod = 'Use a short label like "CBA Visa" — never store full card numbers.';
  }

  const splitNum = Number(values.splitBetween);
  if (!Number.isInteger(splitNum) || splitNum < 1 || splitNum > 20) {
    errors.splitBetween = 'Split count must be between 1 and 20.';
  }

  if (!isSafeHttpUrl(values.cancelUrl)) {
    errors.cancelUrl = 'Enter a valid http:// or https:// URL.';
  }

  if (values.notes.length > 500) {
    errors.notes = 'Notes must be 500 characters or fewer.';
  }

  if (values.reminderEnabled && values.reminderDaysBefore.trim() !== '') {
    const days = Number(values.reminderDaysBefore);
    if (!Number.isInteger(days) || days < 0 || days > 60) {
      errors.reminderDaysBefore = 'Reminder days must be a whole number from 0 to 60.';
    }
  }

  return errors;
}
