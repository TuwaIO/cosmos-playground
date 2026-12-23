'use client';

import { useShop } from '@/components/shell/ShopProvider';

/** Opens the checkout of an order whose invoice is still unpaid, or whose payment the network confirms. */
export function PayButton({
  orderId,
  token,
  payUrl,
  className = 'shop-btn is-sm is-wide',
  label = 'Pay',
}: {
  orderId: string;
  /** The checkout token of the order's invoice. */
  token: string;
  payUrl: string | null;
  className?: string;
  label?: string;
}) {
  const { openCheckout } = useShop();
  return (
    <button type="button" className={className} onClick={() => openCheckout({ orderId, token, payUrl })}>
      {label}
    </button>
  );
}
