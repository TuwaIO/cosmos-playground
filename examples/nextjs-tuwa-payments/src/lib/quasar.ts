import { Quasar, QuasarSDKError } from '@tuwaio/quasar-sdk';

let client: Quasar | undefined;

/** How often a request is sent in all while Quasar refuses it for coming too fast. */
const TRIES = 4;

/** Whether the secret key issues test invoices (`sk_test_…`): the shop then says its payments are test payments. */
export function isTestKey(): boolean {
  return (process.env.QUASAR_SECRET_KEY ?? '').startsWith('sk_test_');
}

/**
 * The Quasar client of the shop, created on first use with the secret key of the Payments app. Server only: the key
 * issues invoices in your name, so never import this file from a client component.
 *
 * The shop takes test payments unless told otherwise: a live key (`sk_live_…`) is refused until
 * `SHOP_LIVE_PAYMENTS=true`, so a deployment meant as a demo cannot issue real invoices by mistake.
 *
 * @throws {Error} When `QUASAR_SECRET_KEY` is not set, or is a live key while `SHOP_LIVE_PAYMENTS` is not `true`.
 */
export function getQuasar(): Quasar {
  const secretKey = process.env.QUASAR_SECRET_KEY;
  if (!secretKey) {
    throw new Error('QUASAR_SECRET_KEY is not set: copy the secret key of your Quasar Payments app into .env');
  }
  if (!isTestKey() && process.env.SHOP_LIVE_PAYMENTS !== 'true') {
    throw new Error(
      'QUASAR_SECRET_KEY is a live key: the shop takes test payments only. Set SHOP_LIVE_PAYMENTS=true to sell for real',
    );
  }
  client ??= new Quasar({ secretKey, baseUrl: process.env.NEXT_PUBLIC_QUASAR_BASE_URL || undefined });
  return client;
}

/**
 * Asks the Payments API of Quasar, and asks again when it refused for speed. Your organization may send a number of
 * requests a second, which its plan sets, and Quasar refuses the rest with `rate_limited` before it does anything with
 * them. The page of an order sends up to four, so two visitors at once are enough. Each try waits for another second, and
 * a little longer than the last one, as whoever else was refused waits too.
 *
 * @param ask - The request.
 * @returns What Quasar answered.
 * @throws {QuasarSDKError} Any other refusal, or this one after {@link TRIES} tries.
 */
export async function askQuasar<T>(ask: (payments: Quasar['payments']) => Promise<T>): Promise<T> {
  const { payments } = getQuasar();
  for (let tried = 1; ; tried += 1) {
    try {
      return await ask(payments);
    } catch (error) {
      const tooFast = error instanceof QuasarSDKError && error.code === 'rate_limited';
      if (!tooFast || tried === TRIES) throw error;
      await new Promise((resolve) => setTimeout(resolve, 1000 + Math.random() * 500 * tried));
    }
  }
}
