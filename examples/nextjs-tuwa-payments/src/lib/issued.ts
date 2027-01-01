import type { Invoice } from '@tuwaio/quasar-sdk';

/** What the paid invoice of an order has to say before the shop fulfils the order. */
type IssuedInvoice = Pick<Invoice, 'total' | 'currency' | 'environment'>;

// What Quasar answered when the shop issued the invoice of each order: the total carries the VAT of the app's settings,
// which the prices of the catalog do not. The demo keeps it in memory, which one server forgets on a restart and several
// servers do not share: a real shop saves it in its database, with the order.
const issued: Map<unknown, IssuedInvoice> = ((
  globalThis as { __tuwaStoreIssued?: Map<unknown, IssuedInvoice> }
).__tuwaStoreIssued ??= new Map());

/**
 * Keeps what the invoice of an order says as it is issued, for the webhook to compare a paid invoice with.
 *
 * @param orderId - The shop's order ID, the `orderId` of the invoice metadata.
 * @param invoice - The invoice `createInvoice` returned.
 */
export function rememberIssued(orderId: string, { total, currency, environment }: Invoice): void {
  issued.set(orderId, { total, currency, environment });
}

/** What was kept of the order a paid invoice names in its metadata, or `undefined` for one this server never issued. */
export function findIssued(orderId: unknown): IssuedInvoice | undefined {
  return issued.get(orderId);
}
