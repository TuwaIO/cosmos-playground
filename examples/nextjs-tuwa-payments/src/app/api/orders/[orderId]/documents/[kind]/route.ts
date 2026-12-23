import { QuasarSDKError } from '@tuwaio/quasar-sdk';

import { findOrder } from '@/lib/orders';
import { askQuasar } from '@/lib/quasar';
import { describeError } from '@/lib/shop';
import { readVisitor } from '@/lib/visitor';

export const runtime = 'nodejs';

const KINDS = ['invoice', 'receipt', 'credit-note'] as const;
type Kind = (typeof KINDS)[number];

const TEXT = { 'Content-Type': 'text/plain; charset=utf-8' };

function notFound(message: string) {
  return new Response(message, { status: 404, headers: TEXT });
}

/** The document is there, or will be in a moment: the browser shows the words, and a later try gets the file. */
function tryAgain(message: string) {
  return new Response(`${message} Try again in a moment.`, { status: 503, headers: { ...TEXT, 'Retry-After': '5' } });
}

// Downloads a document of an order: the invoice PDF, the receipt PDF once it is paid, or the PDF of the credit note
// `?number=` names, which a refund has. Quasar keeps them byte for byte as issued; the secret key stays here. The order is looked up among the invoices of this browser's visitor ID,
// so nobody downloads the documents of another visitor.
export async function GET(request: Request, { params }: { params: Promise<{ orderId: string; kind: string }> }) {
  const { orderId, kind } = await params;
  if (!KINDS.includes(kind as Kind)) return notFound('Unknown document');
  const creditNote = new URL(request.url).searchParams.get('number');
  if (kind === 'credit-note' && !creditNote) return notFound('Name the credit note');
  const visitorId = await readVisitor();
  if (!visitorId) return notFound('No such order');

  try {
    const order = await findOrder(visitorId, orderId);
    if (!order) return notFound('No such order');
    const document = await askQuasar((payments) =>
      creditNote && kind === 'credit-note'
        ? payments.getCreditNote(order.invoiceId, creditNote)
        : payments.getDocument(order.invoiceId, kind as Exclude<Kind, 'credit-note'>),
    );
    const filename = document.filename ?? `${kind}-${order.number ?? order.invoiceId}.pdf`;
    return new Response(Buffer.from(document.bytes), {
      headers: {
        'Content-Type': document.contentType ?? 'application/octet-stream',
        'Content-Disposition': `attachment; filename="${filename.replace(/"/g, '')}"`,
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (error) {
    if (!(error instanceof QuasarSDKError)) throw error;
    if (error.status === 404) return notFound('This document is not issued yet');
    // Issued a moment ago: Quasar numbers a document first, then makes its file
    if (error.code === 'document_pending') return tryAgain('Quasar is still making this document.');
    // Too many requests at once, or no answer at all
    if (error.status === undefined || error.status === 429 || error.status >= 500) {
      // Not the error itself: it carries the address of the request, with the visitor's ID in it
      console.error('[Cosmos Store] A document could not be read:', describeError(error));
      return tryAgain('Quasar did not answer the shop.');
    }
    throw error;
  }
}
