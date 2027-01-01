import {
  isPaymentWebhookEvent,
  isWebhookTestEvent,
  QuasarWebhookError,
  verifyWebhook,
  WEBHOOK_SIGNATURE_HEADER,
} from '@tuwaio/quasar-sdk';
import { isSessionMatchingTarget } from '@tuwaio/sdk/siwx/server';

import { getQuasarWebhooks, saveQuasarWebhook } from '@/lib/quasarWebhookStore';
import { getSession } from '@/lib/session';

export const runtime = 'nodejs';

// For the panel under the transaction block: the webhooks of the transactions that the signed-in wallet sent, or that of
// one of them (`?txKey=`). A webhook holds the `payload` of its transaction, which is nobody else's business
export async function GET(request: Request) {
  const session = await getSession();
  if (!session) return Response.json({ error: 'Sign in with your wallet first.' }, { status: 401 });

  const txKey = new URL(request.url).searchParams.get('txKey');
  const events = getQuasarWebhooks((sender) => isSessionMatchingTarget(session, sender), txKey);
  return Response.json({ events }, { headers: { 'Cache-Control': 'no-store' } });
}

// Receives the webhooks of the Quasar app. Trust nothing in a body before `verifyWebhook`: it checks the signature over
// the raw body and refuses a delivery sent more than 5 minutes ago, so nobody can send a copy of it later.
//
// The template keeps the deliveries in memory, only to show them. In a real app, save them in a database and do slow
// work outside the request: Quasar waits 10 seconds for the answer.
export async function POST(request: Request) {
  const secret = process.env.QUASAR_WEBHOOK_SECRET;
  if (!secret) return Response.json({ error: 'QUASAR_WEBHOOK_SECRET is not set' }, { status: 500 });

  try {
    const event = await verifyWebhook({
      body: await request.text(),
      signature: request.headers.get(WEBHOOK_SIGNATURE_HEADER),
      secret,
    });

    // "Send test event" of the Quasar dashboard, and the events of Quasar Payments: this app has nothing to do for them
    if (isWebhookTestEvent(event) || isPaymentWebhookEvent(event)) return new Response(null, { status: 204 });

    const { id } = saveQuasarWebhook(event);
    console.info(`[Quasar webhook] ${event.action} ${event.txKey}`);
    return Response.json({ eventId: id });
  } catch (error) {
    if (error instanceof QuasarWebhookError) {
      console.warn(`[Quasar webhook] Refused: ${error.code}`);
      return Response.json({ error: error.code }, { status: error.code === 'invalid_body' ? 400 : 401 });
    }
    throw error;
  }
}
