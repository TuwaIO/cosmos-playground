import type { TransactionWebhookEvent } from '@tuwaio/quasar-sdk';

export type QuasarWebhookEvent = {
  id: string;
  event: string;
  payload: TransactionWebhookEvent;
  receivedAt: string;
  processedAt: string;
  status: 'processed';
};

// `senders`: the wallet of each transaction by its key, as its session proved when the transaction was synced
type WebhookStore = { events: QuasarWebhookEvent[]; senders: Map<string, string> };

const MAX_EVENTS = 50;
const MAX_SENDERS = 500;

// In the memory of the server process. It is on `globalThis`, as the Server Actions and the routes of Next.js may each
// have a copy of this module. A real app keeps both in its database
const store: WebhookStore = ((globalThis as { __quasarWebhooks?: WebhookStore }).__quasarWebhooks ??= {
  events: [],
  senders: new Map(),
});

/**
 * Remembers who sent a transaction: its webhook does not say.
 */
export function rememberSender(txKey: string, sender: string): void {
  store.senders.set(txKey, sender);
  const [oldest] = store.senders.keys();
  if (store.senders.size > MAX_SENDERS && oldest) store.senders.delete(oldest);
}

/**
 * Saves a transaction webhook that `verifyWebhook` has verified.
 */
export function saveQuasarWebhook(payload: TransactionWebhookEvent): QuasarWebhookEvent {
  const now = new Date().toISOString();

  const savedEvent: QuasarWebhookEvent = {
    id: `${payload.txKey}:${payload.action}:${payload.timestamp}`,
    event: payload.action,
    payload,
    receivedAt: now,
    processedAt: now,
    status: 'processed',
  };

  const existingIndex = store.events.findIndex((item) => item.id === savedEvent.id);
  if (existingIndex >= 0) {
    store.events[existingIndex] = savedEvent;
  } else {
    store.events.unshift(savedEvent);
    store.events.splice(MAX_EVENTS);
  }

  return savedEvent;
}

/**
 * Returns the saved webhooks of the senders that `isMine` lets through, the newest first; with a `txKey`, those of this
 * transaction only. A webhook whose sender is not known is shown to nobody.
 */
export function getQuasarWebhooks(isMine: (sender: string) => boolean, txKey?: string | null): QuasarWebhookEvent[] {
  return store.events.filter(({ payload }) => {
    if (txKey && payload.txKey !== txKey) return false;
    const sender = store.senders.get(payload.txKey);
    return sender !== undefined && isMine(sender);
  });
}
