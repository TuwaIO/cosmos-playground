'use client';

import Link, { useLinkStatus } from 'next/link';
import type { ComponentProps } from 'react';

/** A mark in the link whose page is on its way: `app.css` draws a line under the header for as long as it is there. */
function Pending() {
  const { pending } = useLinkStatus();
  return pending ? <span className="shop-wait" aria-hidden /> : null;
}

/**
 * A link between the pages of the shop. Quasar answers for every page, which takes seconds when many ask at once: the
 * line under the header says that the click was heard.
 */
export function ShopLink({ children, ...props }: ComponentProps<typeof Link>) {
  return (
    <Link {...props}>
      {children}
      <Pending />
    </Link>
  );
}
