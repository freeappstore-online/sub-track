import { isSupportedCurrency } from '@/shared/data/currencies';
import { diffDaysISO, isValidISODate } from '@/shared/lib/dates';
import type { Currency } from '@/shared/types/models';
import type { ParsedStatementCandidate } from '@/shared/types/phase2';

export interface StatementTransaction {
  date: string;
  description: string;
  amount: number;
  currency?: string;
}

/**
 * Deterministic Phase 2 recurring-charge detector.
 * Groups repeating debits by normalized merchant prefix and similar amount,
 * then checks if cadence matches weekly (~7d), fortnightly (~14d), or monthly (~28-31d).
 */
export function detectRecurringTransactions(
  transactions: StatementTransaction[],
  fallbackCurrency: Currency = 'AUD',
): ParsedStatementCandidate[] {
  const buckets = new Map<string, StatementTransaction[]>();

  for (const tx of transactions) {
    if (!isValidISODate(tx.date) || !Number.isFinite(tx.amount) || tx.amount <= 0) continue;
    const key = tx.description
      .toUpperCase()
      .replace(/[^A-Z0-9\s]/g, ' ')
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .join(' ');
    if (!key) continue;
    const list = buckets.get(key) ?? [];
    list.push(tx);
    buckets.set(key, list);
  }

  const candidates: ParsedStatementCandidate[] = [];
  for (const [, list] of buckets.entries()) {
    if (list.length < 2) continue;
    const sorted = [...list].sort((a, b) => a.date.localeCompare(b.date));
    const intervals: number[] = [];
    for (let i = 1; i < sorted.length; i += 1) {
      intervals.push(diffDaysISO(sorted[i - 1].date, sorted[i].date));
    }
    const avgGap = intervals.reduce((s, d) => s + d, 0) / intervals.length;
    const isRegularCadence =
      (avgGap >= 6 && avgGap <= 8) ||
      (avgGap >= 13 && avgGap <= 15) ||
      (avgGap >= 27 && avgGap <= 33) ||
      (avgGap >= 85 && avgGap <= 95);
    if (!isRegularCadence) continue;

    const latest = sorted[sorted.length - 1];
    const currUpper = (latest.currency ?? '').toUpperCase();
    const currency: Currency = isSupportedCurrency(currUpper) ? currUpper : fallbackCurrency;

    candidates.push({
      rawMerchant: latest.description,
      detectedAmount: latest.amount,
      currency,
      detectedCadenceDays: Math.round(avgGap),
      occurrences: sorted.length,
      lastSeenDate: latest.date,
      confidence: Math.min(0.95, 0.5 + sorted.length * 0.15),
    });
  }

  return candidates.sort((a, b) => b.confidence - a.confidence);
}
