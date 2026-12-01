import { describe, expect, it } from 'vitest';
import { exportSubscriptionsToCsv, importSubscriptionsFromCsv } from './csv-codec';
import {
  CURRENT_SCHEMA_VERSION,
  exportSnapshotToJson,
  migrateAndValidateJsonSnapshot,
} from './json-codec';
import { createDefaultReminderConfig, createDefaultSettings } from '@/app/db';
import { createDefaultFxCache } from '@/shared/data/currencies';
import type { Subscription } from '@/shared/types/models';

const fx = createDefaultFxCache();

describe('CSV and JSON import/export codecs', () => {
  const sample: Subscription = {
    id: 'sub-1',
    name: 'Figma Pro',
    category: 'software',
    regularPrice: 15,
    regularCurrency: 'USD',
    defaultPrice: 23.08,
    defaultCurrency: 'AUD',
    billingCycle: 'monthly',
    startDate: '2026-11-01',
    nextRenewalDate: '2026-12-01',
    isNextRenewalManual: false,
    isTrial: false,
    trialEndDate: null,
    paymentMethod: 'CBA Visa',
    splitBetween: 1,
    notes: 'Design, prototyping & handoff',
    reminderEnabled: true,
    reminderDaysBefore: 5,
    status: 'active',
    createdAt: '2026-11-01T00:00:00Z',
    updatedAt: '2026-11-01T00:00:00Z',
  };

  it('round-trips subscriptions through CSV safely', () => {
    const csv = exportSubscriptionsToCsv([sample]);
    const res = importSubscriptionsFromCsv(csv, 'AUD', fx);
    expect(res.errors).toHaveLength(0);
    expect(res.subscriptions).toHaveLength(1);
    expect(res.subscriptions[0].name).toBe('Figma Pro');
    expect(res.subscriptions[0].regularCurrency).toBe('USD');
    expect(res.subscriptions[0].regularPrice).toBe(15);
  });

  it('strips full card numbers on CSV import', () => {
    const csv = 'name,price,paymentMethod\nNetflix,18.99,4532 1234 5678 9012';
    const res = importSubscriptionsFromCsv(csv, 'AUD', fx);
    expect(res.subscriptions[0].paymentMethod).toBe('');
    expect(res.warnings.length).toBeGreaterThan(0);
  });

  it('round-trips full snapshot through JSON', () => {
    const json = exportSnapshotToJson({
      app: 'subtrack',
      schemaVersion: CURRENT_SCHEMA_VERSION,
      exportedAt: '2026-11-29T00:00:00Z',
      subscriptions: [sample],
      priceHistory: [],
      settings: createDefaultSettings(),
      reminderConfig: createDefaultReminderConfig(),
    });
    const res = migrateAndValidateJsonSnapshot(
      json,
      createDefaultSettings(),
      createDefaultReminderConfig(),
    );
    expect(res.errors).toHaveLength(0);
    expect(res.snapshot?.subscriptions[0].defaultCurrency).toBe('AUD');
  });
});
