import { QuasarSDKError } from '@tuwaio/quasar-sdk';
import { cache } from 'react';

import type { AcceptedMethods } from '@/lib/methods';
import { askQuasar } from '@/lib/quasar';

/**
 * What went wrong, for the log of the shop: a refusal of Quasar with its stable code. An error without a code is no
 * refusal: Quasar did not answer, or something before it did, and its message is the address of the request, the
 * visitor's ID included. Never show it on a page: a refusal tells the seller what to do, not the buyer.
 */
export function describeError(error: unknown): string {
  if (error instanceof QuasarSDKError) {
    if (!error.code) return `Quasar did not answer${error.status ? ` (HTTP ${error.status})` : ''}`;
    const reason = typeof error.details?.reason === 'string' ? ` (${error.details.reason})` : '';
    return `${error.code}${reason}: ${error.message}`;
  }
  return error instanceof Error ? error.message : String(error);
}

/**
 * The active payment methods of your Quasar app, in their order: the pages show what the buyer can pay with, or that
 * nothing can be bought now. Only what a page shows leaves the server (never the wallets that receive the payments, and
 * never why Quasar did not list the methods: the log says it). Read once per request, however many parts of the page ask.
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
    console.error('[TUWA Store] The payment methods could not be read:', describeError(error));
    return { ok: false };
  }
});
