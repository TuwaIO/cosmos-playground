import { QuasarSDKError } from '@tuwaio/quasar-sdk';
import { cache } from 'react';

import type { AcceptedMethods } from '@/lib/methods';
import { askQuasar } from '@/lib/quasar';

/**
 * The message to show for a refusal of Quasar, with its stable code. An error without a code is no refusal: Quasar did
 * not answer, or something before it did, and its message is the address of the request, the visitor's ID included.
 */
export function describeError(error: unknown): string {
  if (error instanceof QuasarSDKError) {
    if (!error.code)
      return `Quasar did not answer${error.status ? ` (HTTP ${error.status})` : ''}. Try again in a moment.`;
    const reason = typeof error.details?.reason === 'string' ? ` (${error.details.reason})` : '';
    return `${error.code}${reason}: ${error.message}`;
  }
  return error instanceof Error ? error.message : String(error);
}

/**
 * The active payment methods of your Quasar app, in their order: the pages show what the buyer can pay with, or why
 * nothing can be bought yet. Only what a page shows leaves the server (never the wallets that receive the payments).
 * Read once per request, however many parts of the page ask.
 */
export const readMethods = cache(async (): Promise<AcceptedMethods> => {
  try {
    const { data } = await askQuasar((payments) => payments.listMethods());
    return {
      ok: true,
      methods: data.map(({ id, name, symbol, chainId, assetId, decimals, featured }) => ({
        id,
        name,
        symbol,
        chainId,
        assetId,
        decimals,
        featured: Boolean(featured),
      })),
    };
  } catch (error) {
    return { ok: false, error: describeError(error) };
  }
});
