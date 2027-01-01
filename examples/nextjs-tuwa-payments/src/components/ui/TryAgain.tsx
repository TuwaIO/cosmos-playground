'use client';

import { useRouter } from 'next/navigation';
import { useTransition } from 'react';

/**
 * Asks the server for the page again, after Quasar did not answer the shop.
 *
 * @param reset - Leaves the error of the page (`error.tsx`).
 */
export function TryAgain({ reset }: { reset?: () => void }) {
  const router = useRouter();
  const [busy, startTransition] = useTransition();
  return (
    <button
      type="button"
      className="shop-btn is-2"
      // With `disabled` the button would lose the focus
      aria-disabled={busy}
      onClick={() => {
        if (busy) return;
        startTransition(() => {
          router.refresh();
          reset?.();
        });
      }}
    >
      {busy ? 'Reading…' : 'Try again'}
    </button>
  );
}
