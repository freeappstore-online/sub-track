import type { Currency, FxRatesCache } from '../types/models';
import { todayLocalISO } from '../lib/dates';

export interface CurrencyMeta {
  code: Currency;
  name: string;
  symbol: string;
  decimals: number;
}

export const CURRENCIES: Record<Currency, CurrencyMeta> = {
  AUD: { code: 'AUD', name: 'Australian Dollar', symbol: 'A$', decimals: 2 },
  USD: { code: 'USD', name: 'US Dollar', symbol: 'US$', decimals: 2 },
  GBP: { code: 'GBP', name: 'British Pound', symbol: '£', decimals: 2 },
  EUR: { code: 'EUR', name: 'Euro', symbol: '€', decimals: 2 },
  NZD: { code: 'NZD', name: 'New Zealand Dollar', symbol: 'NZ$', decimals: 2 },
  CAD: { code: 'CAD', name: 'Canadian Dollar', symbol: 'C$', decimals: 2 },
  JPY: { code: 'JPY', name: 'Japanese Yen', symbol: '¥', decimals: 0 },
  SGD: { code: 'SGD', name: 'Singapore Dollar', symbol: 'S$', decimals: 2 },
  INR: { code: 'INR', name: 'Indian Rupee', symbol: '₹', decimals: 2 },
  CHF: { code: 'CHF', name: 'Swiss Franc', symbol: 'CHF ', decimals: 2 },
};

export const CURRENCY_LIST: CurrencyMeta[] = Object.values(CURRENCIES);

/**
 * Bundled baseline rates relative to 1 AUD (used offline or before live refresh).
 * Live refresh uses ExchangeRate-API (open.er-api.com), which requires no API key.
 */
export const BUNDLED_AUD_RATES: Record<Currency, number> = {
  AUD: 1,
  USD: 0.65,
  GBP: 0.51,
  EUR: 0.61,
  NZD: 1.1,
  CAD: 0.91,
  JPY: 99.5,
  SGD: 0.87,
  INR: 54.8,
  CHF: 0.57,
};

export function createDefaultFxCache(): FxRatesCache {
  return {
    base: 'AUD',
    rates: { ...BUNDLED_AUD_RATES },
    updatedAt: todayLocalISO(),
    source: 'bundled',
  };
}

export function isSupportedCurrency(code: string): code is Currency {
  return code in CURRENCIES;
}

export async function fetchLiveAudRates(): Promise<FxRatesCache> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const res = await fetch('https://open.er-api.com/v6/latest/AUD', {
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`FX API responded ${res.status}`);
    }
    const json = (await res.json()) as {
      result?: string;
      rates?: Record<string, number>;
    };
    if (!json.rates || typeof json.rates !== 'object') {
      throw new Error('Malformed FX response');
    }
    const nextRates: Record<Currency, number> = { ...BUNDLED_AUD_RATES };
    for (const code of Object.keys(CURRENCIES) as Currency[]) {
      const val = json.rates[code];
      if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
        nextRates[code] = val;
      }
    }
    nextRates.AUD = 1;
    return {
      base: 'AUD',
      rates: nextRates,
      updatedAt: todayLocalISO(),
      source: 'live',
    };
  } finally {
    clearTimeout(timer);
  }
}
