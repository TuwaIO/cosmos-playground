'use client';

import { useRouter } from 'next/navigation';
import { useTransition } from 'react';

/**
 * What a page shows when it could not be made: the shop reads its orders from Quasar on every request, and Quasar may be
 * out of reach. The header, the cart and an open checkout stay as they are.
 */
export default function PageError({ reset }: { error: Error; reset: () => void }) {
  const router = useRouter();
  const [busy, startTransition] = useTransition();
  return (
    <div role="alert" className="shop-notice">
      <span className="shop-chip is-bad is-dot">Error</span>
      <h1 className="shop-h2">Quasar did not answer the shop</h1>
      <p className="shop-small">Nothing is lost: the orders and their payments are kept in Quasar.</p>
      <button
        type="button"
        className="shop-btn is-2"
        disabled={busy}
        onClick={() =>
          startTransition(() => {
            router.refresh();
            reset();
          })
        }
      >
        {busy ? 'Reading…' : 'Try again'}
      </button>
    </div>
  );
}
