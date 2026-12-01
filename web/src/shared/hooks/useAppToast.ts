import { type ToastApi, type ToastOptions, useToast as useSdkToast } from '@freeappstore/sdk/ui';
import { useMemo } from 'react';

export const TOAST_DURATION_MS = 3000;

/**
 * App-wide toast hook wrapping `@freeappstore/sdk/ui`'s `useToast` so every
 * toast remains visible for 3 seconds (`3000ms`) unless overridden.
 */
export function useAppToast(): ToastApi {
  const sdkToast = useSdkToast();

  return useMemo(
    () => ({
      show: (message: string, options?: ToastOptions) =>
        sdkToast.show(message, {
          ...options,
          duration: options?.duration ?? TOAST_DURATION_MS,
        }),
      dismiss: sdkToast.dismiss,
    }),
    [sdkToast],
  );
}
