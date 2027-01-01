'use client';

import { ConnectButton } from '@tuwaio/nova-connect/components';
import { ShoppingBagIcon } from '@tuwaio/nova-icons/24/outline';
import { usePathname } from 'next/navigation';
import { useSyncExternalStore } from 'react';

import { ShopError } from '@/components/shell/ShopError';
import { useShop } from '@/components/shell/ShopProvider';
import { ThemeToggle } from '@/components/shell/ThemeToggle';
import { StoreMark } from '@/components/shop/art';
import { ShopLink } from '@/components/ui/ShopLink';
import { appConfig } from '@/configs/appConfig';
import { usePulsarStore } from '@/hooks/pulsarStoreHook';
import { cartItemCount, cartStore, itemsLabel } from '@/lib/cartStore';

const SECTIONS = [
  { href: '/', label: 'Shop', match: (path: string) => path === '/' || path.startsWith('/products') },
  { href: '/club', label: 'Club', match: (path: string) => path.startsWith('/club') },
  { href: '/orders', label: 'Orders', match: (path: string) => path.startsWith('/orders') },
] as const;

/**
 * The header: the shop's mark, its three sections, the cart, the wallet button of Nova Connect and the theme. It stays in
 * sight wherever the page is scrolled to, and what went wrong with a purchase hangs under it.
 */
export function Header() {
  const pathname = usePathname();
  const { setCartOpen } = useShop();
  const transactionPool = usePulsarStore((state) => state.transactionsPool);
  const cart = useSyncExternalStore(cartStore.subscribe, cartStore.getSnapshot, cartStore.getServerSnapshot);
  const count = cartItemCount(cart);

  return (
    <header className="shop-header">
      <div className="shop-head">
        <ShopLink href="/" className="shop-brand" aria-label={`${appConfig.appName}, home`}>
          <StoreMark aria-hidden />
          <span className="shop-brand-name">{appConfig.appName}</span>
        </ShopLink>
        <nav aria-label="Main" className="shop-nav">
          {SECTIONS.map(({ href, label, match }) => (
            <ShopLink key={href} href={href} className="shop-tab" aria-current={match(pathname) ? 'page' : undefined}>
              {label}
            </ShopLink>
          ))}
        </nav>
        <div className="shop-actions">
          <button
            type="button"
            className="shop-cart"
            aria-label={`Cart, ${itemsLabel(count)}`}
            onClick={() => setCartOpen(true)}
          >
            <ShoppingBagIcon className="shop-icon" aria-hidden />
            <span className="shop-hide-phone">Cart</span>
            <span className="shop-count">{count}</span>
          </button>
          <ConnectButton transactionPool={transactionPool} />
          <ThemeToggle />
        </div>
      </div>
      <ShopError />
    </header>
  );
}
