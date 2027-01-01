'use server';

import { Quasar, type Transaction } from '@tuwaio/quasar-sdk';
import { isSessionMatchingTarget } from '@tuwaio/sdk/siwx/server';

import { appConfig } from '@/configs/appConfig';
import { rememberSender } from '@/lib/quasarWebhookStore';
import { getSession } from '@/lib/session';

const quasar = new Quasar({
  secretKey: process.env.QUASAR_SECRET_KEY ?? '',
  baseUrl: process.env.NEXT_PUBLIC_QUASAR_BASE_URL,
});

/**
 * Sends a new Pulsar transaction to Quasar (`onRemoteCreate` of the Pulsar store). Refuses transactions that the
 * signed-in wallet did not send, so nobody can spend the quota of the app for another address.
 */
export async function syncTransaction(tx: Transaction): Promise<{ success: boolean; error?: string }> {
  const session = await getSession();
  if (!session || !isSessionMatchingTarget(session, tx.from, tx.chainId)) {
    return { success: false, error: 'The signed-in wallet did not send this transaction.' };
  }

  try {
    const { duplicate } = await quasar.pulsar.syncCreate(tx, appConfig.appName);
    // Its webhook will be shown to this wallet alone. Of a transaction that Quasar had already, a request proves nothing
    if (!duplicate) rememberSender(tx.txKey, tx.from);
    return { success: true };
  } catch (error) {
    // The reason is for your log: the browser gets nothing about your server
    console.error('A transaction was not synced:', error);
    return { success: false, error: 'Quasar did not save the transaction.' };
  }
}

/**
 * Returns one page of the Quasar history of the signed-in wallet, or `null` for another address.
 */
export async function getHistory(params: { walletAddress: string; page?: number }) {
  const session = await getSession();
  if (!session || !isSessionMatchingTarget(session, params.walletAddress)) {
    return null;
  }

  return quasar.pulsar.getHistory({
    walletAddress: params.walletAddress,
    page: params.page,
    limit: 10,
    appName: appConfig.appName,
  });
}
