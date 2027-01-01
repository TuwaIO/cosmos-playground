'use client';

import { EVMConnectorsWatcher } from '@tuwaio/evm-sdk/nova-connect';
import { satelliteEVMAdapter } from '@tuwaio/evm-sdk/satellite';
import { NovaConnectProvider, type NovaConnectProviderProps, NovaSiwxServiceError } from '@tuwaio/sdk/nova-connect';
import { SatelliteConnectProvider } from '@tuwaio/sdk/nova-connect/satellite';
import { type ReactNode } from 'react';

import { appEVMChains, wagmiConfig } from '@/configs/appConfig';
import { usePulsarStore } from '@/hooks/pulsarStoreHook';
import { NovaTransactionsProvider } from '@/providers/NovaTransactionsProvider';

// Created once: a new adapter on every render would make the provider update its store each time
const satelliteAdapter = satelliteEVMAdapter(wagmiConfig, appEVMChains);

// An outage of the server says nothing of the wallet: with this error Nova Connect keeps a connected wallet and tries
// again. After `null` or any other error it takes the sign-in for failed and disconnects the wallet
async function askServer(path: string, init?: RequestInit) {
  const res = await fetch(path, init).catch(() => null);
  if (!res || res.status >= 500) throw new NovaSiwxServiceError(`${path} did not answer`);
  return res;
}

// Sign-in against the routes of src/app/api/siwx/[...siwx]/route.ts
const siwx: NovaConnectProviderProps['siwx'] = {
  expirationSeconds: 1800,
  getNonce: async () => {
    const res = await askServer('/api/siwx/nonce');
    return ((await res.json()) as { nonce: string }).nonce;
  },
  verifier: async (payload) => {
    const res = await askServer('/api/siwx/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return res.ok ? res.json() : null;
  },
  destroyer: async () => {
    await fetch('/api/siwx/logout', { method: 'POST' });
  },
  onError: (error) => {
    console.warn('[SIWX Auth Error]', error);
  },
};

export function SatelliteConnectProviders({ children }: { children: ReactNode }) {
  const transactionsPool = usePulsarStore((state) => state.transactionsPool);
  const getAdapter = usePulsarStore((state) => state.getAdapter);
  const removeTxFromPool = usePulsarStore((state) => state.removeTxFromPool);

  return (
    // rememberWallet={false}: the wallet is reconnected only until the tab closes, unless the user ticks
    // "Remember this wallet" in the connect modal
    <SatelliteConnectProvider adapter={satelliteAdapter} autoConnect rememberWallet={false}>
      <EVMConnectorsWatcher wagmiConfig={wagmiConfig} />
      <NovaTransactionsProvider />
      <NovaConnectProvider
        appChains={appEVMChains}
        transactionPool={transactionsPool}
        pulsarAdapter={getAdapter() as NovaConnectProviderProps['pulsarAdapter']}
        removeTxFromPool={removeTxFromPool}
        siwx={siwx}
        withBalance
        withChain
        legal={{ termsUrl: 'https://tuwa.io/terms', privacyUrl: 'https://tuwa.io/privacy' }}
      >
        {children}
      </NovaConnectProvider>
    </SatelliteConnectProvider>
  );
}
