import type { InvoiceStatus } from '@tuwaio/quasar-sdk';

/** The tone of a status chip: its frame and text colour. */
export type Tone = 'ok' | 'warn' | 'bad' | 'neutral';

/** How the shop names and colours the nine statuses of a Quasar invoice. */
export const INVOICE_STATUS: Record<InvoiceStatus, { label: string; tone: Tone }> = {
  open: { label: 'Awaiting payment', tone: 'warn' },
  processing: { label: 'Processing', tone: 'warn' },
  paid: { label: 'Paid', tone: 'ok' },
  underpaid: { label: 'Underpaid', tone: 'warn' },
  needs_review: { label: 'Needs review', tone: 'warn' },
  partially_refunded: { label: 'Partially refunded', tone: 'neutral' },
  refunded: { label: 'Refunded', tone: 'neutral' },
  expired: { label: 'Expired', tone: 'bad' },
  cancelled: { label: 'Cancelled', tone: 'bad' },
};

/** The statuses of an invoice the buyer can still pay from the shop. */
export const PAYABLE: readonly InvoiceStatus[] = ['open', 'underpaid'];

/** The statuses of an invoice whose money reached the shop: the order is fulfilled, and a member's order counts. */
export const SETTLED: readonly InvoiceStatus[] = ['paid', 'partially_refunded'];

/** The statuses of an invoice of whose payment something went back: it has a credit note for each refund. */
export const REFUNDED: readonly InvoiceStatus[] = ['partially_refunded', 'refunded'];

/** The statuses the order page keeps reading for: a payment may still change them. */
export const IN_FLIGHT: readonly InvoiceStatus[] = ['open', 'processing', 'underpaid'];

/**
 * What the shop says for the steps of an invoice's ledger it shows in the timeline of an order. The ledger has more of
 * them, which are between the shop and Quasar: the timeline leaves out a step that has no words here.
 */
export const TIMELINE_TEXT: Record<string, string> = {
  'invoice.issued': 'The shop issued the invoice.',
  'invoice.document_issued': 'Quasar made the PDF of the invoice.',
  'invoice.processing': 'Quasar saw the payment on the network.',
  'invoice.paid': 'Confirmed on-chain. The shop fulfilled the order.',
  'invoice.underpaid': 'Less than the price arrived. The rest can still be paid.',
  'invoice.needs_review': 'The payment waits for the shop to accept or return it.',
  'invoice.payment_accepted': 'The shop accepted the payment.',
  'invoice.expired': 'The invoice was not paid in time.',
  'invoice.cancelled': 'The shop cancelled the invoice.',
  'invoice.replaced': 'The shop corrected the invoice: another one takes its place.',
  'invoice.transfer_unmatched': 'A transfer arrived that nothing ties to this order. It paid none of it.',
  'invoice.transfer_unmatched_voided': 'That transfer paid another invoice of the shop.',
  'invoice.partially_refunded': 'A part of the payment went back to the buyer.',
  'invoice.refunded': 'The payment went back to the buyer.',
  'payment.submitted': 'The wallet sent the transaction.',
  'payment.detected': 'Quasar saw the payment on the network.',
  'payment.verified': 'Quasar checked the transfer and credited the invoice.',
  'payment.finalized': 'Read again after the network settled: the payment stands.',
  'payment.reverted': 'The network dropped the payment after it was credited.',
  'payment.rejected': 'The transaction did not pay the invoice.',
  'payment.unverified': 'Something arrived that Quasar cannot confirm by itself. The shop checks it.',
  'payment.carried_over': 'The payment came along from the invoice this one corrects.',
  'receipt.issued': 'Quasar made the PDF of the receipt.',
  'credit_note.issued': 'Quasar issued a credit note.',
  'refund.requested': 'The shop started a refund.',
  'refund.repriced': 'Quasar priced the refund again before it was sent.',
  'refund.submitted': 'The shop sent the refund.',
  'refund.withdrawn': 'The shop took the refund back before it was sent.',
  'refund.confirmed': 'The refund is confirmed on-chain.',
  'refund.finalized': 'Read again after the network settled: the refund stands.',
  'refund.failed': 'The refund did not go through.',
  'refund.short_closed': 'Less than the refund arrived, and the shop sends no more of it.',
  'refund.reverted': 'The network dropped the refund after it was confirmed.',
};
