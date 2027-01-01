'use client';

import { XMarkIcon } from '@tuwaio/nova-icons/24/outline';

import { useShop } from '@/components/shell/ShopProvider';

function Message({ text }: { text: string }) {
  return (
    <div className="shop-stack" style={{ gap: 8, alignItems: 'flex-start', minWidth: 0 }}>
      <span className="shop-chip is-bad is-dot">The invoice was not issued</span>
      <p className="shop-small" style={{ overflowWrap: 'anywhere' }}>
        {text}
      </p>
    </div>
  );
}

/**
 * Why the last purchase was not issued, under the header, until the visitor closes it or buys again. The open cart would
 * cover it and shows the message itself (`CartError`).
 */
export function ShopError() {
  const { error, dismissError, cartOpen } = useShop();
  if (!error || cartOpen) return null;
  return (
    <div className="shop-page shop-fault">
      <div className="shop-col">
        <div
          role="alert"
          className="shop-notice"
          style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
        >
          <Message text={error} />
          <button type="button" className="shop-btn is-2 is-icon is-sm" aria-label="Close" onClick={dismissError}>
            <XMarkIcon className="shop-icon" aria-hidden />
          </button>
        </div>
      </div>
    </div>
  );
}

/** Why the cart was not checked out, over the button that was pressed, until the visitor tries again or closes the cart. */
export function CartError() {
  const { error } = useShop();
  return (
    error && (
      <div role="alert">
        <Message text={error} />
      </div>
    )
  );
}
