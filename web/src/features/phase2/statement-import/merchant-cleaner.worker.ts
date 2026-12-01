/// <reference lib="webworker" />

/**
 * Phase 2 Web Worker seam for optional in-browser merchant cleanup
 * (e.g., lazy-loaded Transformers.js / WebLLM). Never imported by v1 entry graph.
 */
self.onmessage = async (event: MessageEvent<{ type: string; rawNames?: string[] }>) => {
  if (event.data?.type === 'CLASSIFY_MERCHANTS') {
    const names = event.data.rawNames ?? [];
    self.postMessage({
      type: 'CLASSIFY_RESULT',
      results: names.map((rawMerchant) => ({
        rawMerchant,
        cleanName: rawMerchant,
        category: 'other',
      })),
    });
  }
};
