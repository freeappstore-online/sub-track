import type { Currency, SubscriptionCategory } from './models';

export interface ParsedStatementCandidate {
  rawMerchant: string;
  detectedAmount: number;
  currency: Currency;
  detectedCadenceDays: number;
  occurrences: number;
  lastSeenDate: string;
  suggestedName?: string;
  suggestedCategory?: SubscriptionCategory;
  confidence: number;
}

export interface MerchantClassifierPort {
  classifyMerchants(rawNames: string[]): Promise<
    Array<{
      rawMerchant: string;
      cleanName: string;
      category: SubscriptionCategory;
    }>
  >;
}

export interface CuratedPlanOption {
  serviceSlug: string;
  serviceName: string;
  region: string;
  planName: string;
  monthlyPrice: number;
  yearlyPrice?: number;
  currency: Currency;
  notes?: string;
}

export interface DealLookupPort {
  lookupServiceDeals(serviceName: string, region: string): Promise<CuratedPlanOption[]>;
}

export interface SummaryExplainerPort {
  explainNumbers(question: string, summarySnapshot: Record<string, unknown>): Promise<string>;
}
