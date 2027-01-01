'use client';

import { createPulsarStore, type Transaction } from '@tuwaio/pulsar-core';
import { pulsarEvmAdapter } from '@tuwaio/pulsar-evm';
import { createBoundedUseStore } from '@tuwaio/pulsar-react';
import { pulsarSolanaAdapter } from '@tuwaio/pulsar-solana';

import { appEVMChains, solanaRPCUrls, wagmiConfig } from '@/configs/appConfig';

// The Pulsar store tracks the payments and refunds the checkout and the refund window hand over: each gets a Nova
// Transactions toast, also once the buyer closed the checkout, and stays in the wallet's history
export const pulsarStore = createPulsarStore<Transaction>({
  name: 'payments-shop-transactions',
  adapter: [pulsarEvmAdapter(wagmiConfig, appEVMChains), pulsarSolanaAdapter({ rpcUrls: solanaRPCUrls })],
});

export const usePulsarStore = createBoundedUseStore(pulsarStore);
