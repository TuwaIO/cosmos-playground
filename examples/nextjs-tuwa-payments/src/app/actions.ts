'use server';

import { appConfig } from '@/configs/appConfig';
import { CLUB, CURRENCY, findProduct, MAX_QUANTITY } from '@/lib/catalog';
import { rememberIssued } from '@/lib/issued';
import { findOrder, findUnpaidOrder, listOrders, type OrderKind, type PurchaseLine } from '@/lib/orders';
import { askQuasar } from '@/lib/quasar';
import { describeError, readMethods } from '@/lib/shop';
import { SETTLED } from '@/lib/status';
import { ensureVisitor, readVisitor } from '@/lib/visitor';

/** What a purchase returns to the page: the order and the checkout token of its invoice, or why it cannot be paid. */
export type CheckoutStart =
  { ok: true; orderId: string; checkoutToken: string; payUrl: string | null } | { ok: false; error: string };

/** What the buyer reads when Quasar issued no invoice, whatever the reason: that is for the log of the shop. */
const NO_INVOICE = 'The payment could not be started. Try again in a minute.';

/**
 * Starts a purchase: the order this browser has for the same lines comes back while it is unpaid, and otherwise one
 * invoice is issued for them. The buyer's external ID is the visitor ID of the browser, so the shop lists the order for
 * this browser only; the order ID goes to the metadata, and the webhooks bring it back. The idempotency key makes a
 * repeated request for the same order return the same invoice instead of a second one.
 */
async function startOrder(kind: OrderKind, lines: PurchaseLine[]): Promise<CheckoutStart> {
  const accepted = await readMethods();
  // Quasar issues an invoice even when the app has no methods, but nobody could pay it
  if (!accepted.ok || accepted.methods.length === 0) return { ok: false, error: NO_INVOICE };
  try {
    const known = await readVisitor();
    const orders = known ? await listOrders(known) : [];
    if (kind === 'club' && orders.some((order) => order.kind === 'club' && SETTLED.includes(order.status))) {
      return { ok: false, error: 'This browser is a member of TUWA Club already' };
    }
    const unpaid = findUnpaidOrder(orders, kind, lines);
    if (unpaid?.checkoutToken) {
      return { ok: true, orderId: unpaid.id, checkoutToken: unpaid.checkoutToken, payUrl: unpaid.payUrl };
    }

    const visitorId = await ensureVisitor();
    const orderId = crypto.randomUUID();
    const order = {
      currency: CURRENCY,
      lineItems: lines.map(({ name, description, quantity, unitPrice }) => ({
        name,
        description,
        quantity: String(quantity),
        unitPrice,
      })),
      buyer: { externalId: visitorId },
      metadata: { orderId, kind },
      expiresInMinutes: 60,
      // Where the checkout sends the buyer: the page of the order, or back to the shop
      successUrl: `${appConfig.appUrl}/orders/${orderId}`,
      cancelUrl: appConfig.appUrl,
    } as const;
    const { invoice, checkoutToken, payUrl } = await askQuasar((payments) =>
      payments.createInvoice(order, { idempotencyKey: `order_${orderId}` }),
    );
    // The webhook compares the paid invoice with this before the order is fulfilled
    rememberIssued(orderId, invoice);
    if (!checkoutToken) return { ok: false, error: `Invoice ${invoice.number ?? invoice.id} cannot be paid` };
    return { ok: true, orderId, checkoutToken, payUrl };
  } catch (error) {
    // The reason is for your log: the buyer reads nothing about your server
    console.error('[TUWA Store] No invoice was issued:', describeError(error));
    return { ok: false, error: NO_INVOICE };
  }
}

/** A line of the catalog for a product and a quantity, or what is wrong with them. The prices are the catalog's. */
function lineOf(productId: unknown, quantity: unknown): PurchaseLine | string {
  const product = findProduct(String(productId));
  if (!product) return `Unknown product ${String(productId)}`;
  if (typeof quantity !== 'number' || !Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QUANTITY) {
    return `Choose 1 to ${MAX_QUANTITY} of ${product.name}`;
  }
  return { name: product.name, description: product.description, quantity, unitPrice: product.price };
}

/** "Buy now": one product, paid in the checkout at once. */
export async function buyProduct(productId: string, quantity = 1): Promise<CheckoutStart> {
  const line = lineOf(productId, quantity);
  return typeof line === 'string' ? { ok: false, error: line } : startOrder('product', [line]);
}

/**
 * Checks out the cart: one invoice with a line per product. The cart comes from the browser, so the products and
 * quantities are checked against the catalog.
 */
export async function checkoutCart(cart: { productId: string; quantity: number }[]): Promise<CheckoutStart> {
  if (!Array.isArray(cart) || cart.length === 0 || cart.length > 20) return { ok: false, error: 'The cart is empty' };
  if (new Set(cart.map((item) => item?.productId)).size !== cart.length) {
    return { ok: false, error: 'A product is in the cart twice' };
  }
  const lines: PurchaseLine[] = [];
  for (const item of cart) {
    const line = lineOf(item?.productId, item?.quantity);
    if (typeof line === 'string') return { ok: false, error: line };
    lines.push(line);
  }
  return startOrder('cart', lines);
}

/** Joins TUWA Club: one invoice, paid once. A browser that is a member already is told so. */
export async function joinClub(): Promise<CheckoutStart> {
  return startOrder('club', [{ name: CLUB.name, description: CLUB.description, quantity: 1, unitPrice: CLUB.price }]);
}

/**
 * Whether an order of this browser is paid. The page asks it of the order the cart was checked out as: whoever closed the
 * tab while the network confirmed the payment comes back to a cart that is paid for.
 */
export async function isOrderPaid(orderId: string): Promise<boolean> {
  const visitorId = await readVisitor();
  if (!visitorId || typeof orderId !== 'string') return false;
  const order = await findOrder(visitorId, orderId);
  return order !== null && SETTLED.includes(order.status);
}
