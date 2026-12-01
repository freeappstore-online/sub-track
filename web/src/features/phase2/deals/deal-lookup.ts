import { fas } from '@/app/fas';
import type { CuratedPlanOption, DealLookupPort } from '@/shared/types/phase2';

/**
 * Phase 2 Deal Lookup adapter.
 * - Bundled plans are loaded lazily via dynamic import() so they stay out of the v1 bundle.
 * - Optional live lookups via fas.proxy send ONLY the service name and region, never user spend.
 */
export class Phase2DealLookup implements DealLookupPort {
  async lookupServiceDeals(serviceName: string, region = 'AU'): Promise<CuratedPlanOption[]> {
    const mod = await import('./curated-plans.json');
    const bundled = (mod.default as CuratedPlanOption[]).filter(
      (p) =>
        p.region === region &&
        p.serviceName.toLowerCase().includes(serviceName.trim().toLowerCase()),
    );
    return bundled;
  }

  async lookupLiveViaProxy(serviceName: string, region = 'AU'): Promise<Response> {
    const params = new URLSearchParams({
      service: serviceName.trim(),
      region,
    });
    // Host must be allowlisted via `fas proxy allow` before enabling live lookups in Phase 2
    return fas.proxy.fetch(`deals.example.invalid/v1/plans?${params.toString()}`);
  }
}
