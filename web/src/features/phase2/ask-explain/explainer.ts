import type { SummaryExplainerPort } from '@/shared/types/phase2';

/**
 * Phase 2 "Ask" explainer seam.
 * Receives ONLY pre-calculated metrics from `useDashboardMetrics` — the model
 * must never perform arithmetic itself.
 */
export class Phase2SummaryExplainer implements SummaryExplainerPort {
  async explainNumbers(
    question: string,
    summarySnapshot: Record<string, unknown>,
  ): Promise<string> {
    // Lazy model pipeline loads here in Phase 2 via dynamic import()
    return `Pre-computed summary ready for "${question}" (${Object.keys(summarySnapshot).length} metric groups). Connect the Phase 2 in-browser model adapter to narrate these figures.`;
  }
}
