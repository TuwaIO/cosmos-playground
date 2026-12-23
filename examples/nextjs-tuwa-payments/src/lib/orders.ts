import { formatBaseUnits } from '@tuwaio/orbit-core';
import type { Invoice, InvoiceStatus, LedgerEvent, Refund } from '@tuwaio/quasar-sdk';

import { CURRENCY } from '@/lib/catalog';
import { type ShopMethod } from '@/lib/methods';
import { askQuasar } from '@/lib/quasar';
import { IN_FLIGHT, TIMELINE_TEXT } from '@/lib/status';

// The shop has no database. An order is a Quasar invoice: issued with the visitor's ID as the buyer's external ID and
// with the shop's order ID in its metadata. The pages read the invoices of the visitor from Quasar, so a visitor sees
// their own orders only, on any number of servers. A real shop keeps its orders in its own database and fulfils them
// from the webhooks (`src/app/api/webhooks/quasar/route.ts`).

/** What an order is: a cart, one product bought at once, or the membership of Cosmos Club. */
export type OrderKind = 'cart' | 'product' | 'club';

export type OrderLine = { name: string; quantity: string; unitPrice: string; net: string };

/** A line of a purchase before its invoice is issued: a product of the catalog, at its price there. */
export type PurchaseLine = { name: string; description?: string; quantity: number; unitPrice: string };

/** The payment of an order, from the settlement of its invoice. */
export type OrderPayment = {
  /** Token symbol and CAIP-2 chain of the method paid with, when the app still lists it. */
  symbol: string | null;
  chainId: string | null;
  /** Amount received, as a decimal string of the token; `null` when the method is no longer listed. */
  amountPaid: string | null;
  txHash: string | null;
  /** The address that paid. */
  payer: string | null;
  paidAt: string | null;
};

export type Order = {
  /** The shop's order ID (the `orderId` of the invoice metadata): the address of the order page. */
  id: string;
  invoiceId: string;
  /** Series number (`TEST-…` for invoices issued with a test key). */
  number: string | null;
  kind: OrderKind;
  title: string;
  status: InvoiceStatus;
  total: string;
  currency: string;
  issuedAt: string;
  /** Until when the invoice can be paid. */
  dueAt: string | null;
  lines: OrderLine[];
  /** Opens the checkout while the invoice can be paid. */
  checkoutToken: string | null;
  /** The payment page of the invoice on the Quasar dashboard. */
  payUrl: string | null;
  payment: OrderPayment | null;
  /** Whether the invoice has an address of its own: what is paid to it stays there until the shop collects it. */
  hasOwnAddress: boolean;
  /** Whether the receipt exists (the invoice is paid). */
  hasReceipt: boolean;
  refundedTotal: string;
};

/** A step of an order's timeline: an event of the invoice's ledger in Quasar. */
export type TimelineEntry = { id: string; type: string; at: string; text: string };

/** What the ledger of an invoice tells of its order. */
export type OrderHistory = {
  timeline: TimelineEntry[];
  /** A payment was sent, and Quasar has not said yet what became of it: nobody should be asked to pay again. */
  isPaymentOnItsWay: boolean;
};

const KINDS: readonly OrderKind[] = ['cart', 'product', 'club'];

/** Pages of 100 invoices the shop reads for one visitor at most. */
const MAX_PAGES = 3;

/** What the order is called in the lists: the first line, and how many others. */
export function titleOf(lines: readonly { name: string }[]): string {
  if (lines.length === 0) return 'Order';
  return lines.length === 1 ? lines[0].name : `${lines[0].name} + ${lines.length - 1} more`;
}

/** The order of an invoice, or `null` for an invoice the shop did not issue as an order. */
function toOrder(invoice: Invoice, methods: readonly ShopMethod[]): Order | null {
  const orderId = invoice.metadata?.orderId;
  if (typeof orderId !== 'string') return null;
  const kind = KINDS.find((item) => item === invoice.metadata?.kind) ?? 'cart';
  const settlement = invoice.settlement;
  const method = settlement ? methods.find((item) => item.id === settlement.methodId) : undefined;
  return {
    id: orderId,
    invoiceId: invoice.id,
    number: invoice.number,
    kind,
    title: titleOf(invoice.lineItems),
    status: invoice.status,
    total: invoice.total,
    currency: invoice.currency,
    issuedAt: invoice.issuedAt ?? invoice.createdAt,
    dueAt: invoice.dueAt,
    lines: invoice.lineItems.map(({ name, quantity, unitPrice, net }) => ({ name, quantity, unitPrice, net })),
    checkoutToken: invoice.checkoutToken,
    payUrl: invoice.payUrl,
    payment: settlement
      ? {
          symbol: method?.symbol ?? null,
          chainId: settlement.chainId,
          amountPaid: method ? (formatBaseUnits(settlement.amountPaid, method.decimals) ?? null) : null,
          txHash: settlement.txHash,
          payer: settlement.originWallet,
          paidAt: settlement.paidAt,
        }
      : null,
    hasOwnAddress: Boolean(invoice.receivingAddress),
    hasReceipt: Boolean(invoice.receiptNumber),
    refundedTotal: invoice.refundedTotal,
  };
}

/**
 * The orders of a visitor, newest first: the invoices of the app whose buyer has the visitor's ID.
 *
 * @param visitorId - The visitor ID of the browser (`readVisitor`).
 * @param methods - The payment methods of the app, to name what an order was paid with.
 * @throws {QuasarSDKError} When Quasar refuses the request.
 */
export async function listOrders(visitorId: string, methods: readonly ShopMethod[] = []): Promise<Order[]> {
  const orders: Order[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const { data, nextCursor } = await askQuasar((payments) =>
      payments.listInvoices({ externalId: visitorId, limit: 100, cursor }),
    );
    for (const invoice of data) {
      const order = toOrder(invoice, methods);
      if (order) orders.push(order);
    }
    if (!nextCursor) break;
    cursor = nextCursor;
  }
  return orders;
}

/**
 * One order of a visitor. It is looked up among the visitor's own invoices, so the ID of another visitor's order finds
 * nothing.
 */
export async function findOrder(
  visitorId: string,
  orderId: string,
  methods: readonly ShopMethod[] = [],
): Promise<Order | null> {
  return (await listOrders(visitorId, methods)).find((order) => order.id === orderId) ?? null;
}

/** The lines of a purchase as one text, whatever order the cart has them in. */
function linesKey(lines: readonly { name: string; quantity: string | number; unitPrice: string }[]): string {
  return lines
    .map(({ name, quantity, unitPrice }) => `${Number(quantity)} × ${name} @ ${Number(unitPrice)}`)
    .sort()
    .join('\n');
}

/**
 * The order a purchase has already: the visitor's newest one of the same products, quantities and prices that waits for
 * its payment, or whose payment the network still confirms. Whoever closed the checkout and buys the same again gets it
 * back: a second invoice would list the purchase twice, and both could be paid. An order that is paid, cancelled or past
 * its due date never comes back.
 *
 * @param orders - The orders of the visitor, newest first ({@link listOrders}).
 * @param kind - What is bought: the cart, one product or the membership.
 * @param lines - The lines of the purchase.
 */
export function findUnpaidOrder(
  orders: readonly Order[],
  kind: OrderKind,
  lines: readonly PurchaseLine[],
): Order | undefined {
  const wanted = linesKey(lines);
  return orders.find(
    (order) =>
      order.kind === kind &&
      IN_FLIGHT.includes(order.status) &&
      order.checkoutToken !== null &&
      // Quasar marks an invoice as expired within a minute of its due date
      (order.status === 'processing' || order.dueAt === null || Date.parse(order.dueAt) > Date.now()) &&
      order.currency === CURRENCY &&
      linesKey(order.lines) === wanted,
  );
}

/** A refund that was asked for and whose transaction no wallet has sent yet. */
export interface WaitingRefund {
  /** The refund in Quasar. */
  id: string;
  /** Its amount in the invoice currency. */
  amount: string;
  /** The invoice currency. */
  currency: string;
}

/** What the merchant controls of an order need to know of its refunds. */
export interface OrderRefunds {
  /** What a new refund may ask for, in the invoice currency. */
  left: string;
  /** Whether everything received can still go back as it came: only while nothing of it was refunded. */
  canReturnWhole: boolean;
  /** The refunds that wait for their transaction, newest first. */
  waiting: WaitingRefund[];
}

/**
 * Whether a refund of the order's payment waits for its transaction. A refund of what was overpaid, and one of a transfer
 * that paid no invoice, are apart from it: they are started and withdrawn in the Quasar dashboard.
 */
export function isWaitingRefund({ status, mode, unmatchedTransfer }: Refund): boolean {
  return status === 'requested' && mode !== 'excess' && !unmatchedTransfer;
}

const cents = (amount: string | undefined) => Math.round(Number(amount ?? 0) * 100);

/**
 * The refunds of an invoice, for the merchant controls of the order page. A refund on its way is taken off what is left;
 * one that waits for its transaction is not, as a new refund takes its place (`requestRefund`). Quasar checks the amount
 * again when the refund is asked for. Call it in merchant mode only.
 */
export async function orderRefunds(invoiceId: string): Promise<OrderRefunds> {
  const invoice = await askQuasar((payments) => payments.getInvoice(invoiceId));
  const limit = cents(invoice.refundLimit ?? invoice.total);
  const sent = invoice.refunds.filter(
    ({ status, mode, unmatchedTransfer }) => status === 'submitted' && mode !== 'excess' && !unmatchedTransfer,
  );
  const left = sent.reduce(
    (rest, { amount }) => rest - cents(amount),
    limit - cents(invoice.refundedTotal) - cents(invoice.refundShort),
  );
  const isExcessUnderWay = invoice.refunds.some(
    ({ status, mode }) => mode === 'excess' && (status === 'requested' || status === 'submitted'),
  );
  return {
    left: (Math.max(0, left) / 100).toFixed(2),
    canReturnWhole: left === limit && !isExcessUnderWay,
    waiting: invoice.refunds.filter(isWaitingRefund).map(({ id, amount, currency }) => ({ id, amount, currency })),
  };
}

/**
 * The transactions the payment page tells the buyer nothing of, such as dust somebody sent: every hand-over of theirs
 * (`payment.submitted`) carries `aside`.
 */
function setAside(steps: readonly LedgerEvent[]): Set<string | null> {
  const handedOver = steps.filter(({ type }) => type === 'payment.submitted');
  const told = new Set(
    handedOver.filter(({ data }) => !(data as { aside?: boolean } | null)?.aside).map(({ txHash }) => txHash),
  );
  return new Set(handedOver.map(({ txHash }) => txHash).filter((txHash) => !told.has(txHash)));
}

/** The steps that say what became of a payment that was sent. */
const PAYMENT_ENDED = ['payment.verified', 'payment.rejected', 'payment.unverified'];

/**
 * The history of an order: the steps of its ledger in Quasar that the shop has words for (`TIMELINE_TEXT`), oldest
 * first, and whether a payment is on its way. The webhooks of the app carry the steps a shop acts on.
 */
export async function orderHistory(invoiceId: string): Promise<OrderHistory> {
  const { data } = await askQuasar((payments) => payments.getEvents(invoiceId, { limit: 100 }));
  const untold = setAside(data);
  const steps = data.filter(({ txHash }) => !(txHash && untold.has(txHash)));
  const ended = new Set(steps.filter(({ type }) => PAYMENT_ENDED.includes(type)).map(({ txHash }) => txHash));
  return {
    timeline: steps
      .filter(({ type }) => type in TIMELINE_TEXT)
      .map(({ id, type, createdAt }) => ({ id, type, at: createdAt, text: TIMELINE_TEXT[type] })),
    isPaymentOnItsWay: steps.some(({ type, txHash }) => type === 'payment.submitted' && !ended.has(txHash)),
  };
}

/**
 * The numbers of the credit notes of an order, oldest first: Quasar issues one for each refund of its payment.
 *
 * @param invoiceId - The invoice of the order.
 */
export async function orderCreditNotes(invoiceId: string): Promise<string[]> {
  const { data } = await askQuasar((payments) => payments.listInvoiceDocuments(invoiceId, { limit: 100 }));
  return data
    .filter(({ kind, format }) => kind === 'credit_note' && format === 'pdf')
    .map(({ number }) => number)
    .reverse();
}
