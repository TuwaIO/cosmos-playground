'use client';

import { TryAgain } from '@/components/ui/TryAgain';

/**
 * What a page shows when it could not be made: the shop reads its orders from Quasar on every request, and Quasar may be
 * out of reach. The header, the cart and an open checkout stay as they are.
 */
export default function PageError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div role="alert" className="shop-notice">
      <span className="shop-chip is-bad is-dot">Error</span>
      <h1 className="shop-h2">This page cannot be loaded right now</h1>
      <p className="shop-small">
        Quasar did not answer the shop. Nothing is lost: the orders and their payments are kept there.
      </p>
      <TryAgain reset={reset} />
    </div>
  );
}
