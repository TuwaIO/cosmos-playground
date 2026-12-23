'use client';

import { useEffect } from 'react';

import { cartStore } from '@/lib/cartStore';

/** Empties the cart when the order it was checked out as is among the paid ones a page shows. It renders nothing. */
export function PaidOrders({ ids }: { ids: string[] }) {
  const key = ids.join(' ');
  useEffect(() => {
    for (const id of key.split(' ')) cartStore.paid(id);
  }, [key]);
  return null;
}
