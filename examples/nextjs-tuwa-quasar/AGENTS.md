# AGENTS.md: nextjs-tuwa-quasar

This app is the full-stack Next.js template: EVM and Solana wallets, SIWX sign-in, transactions synced to Quasar with the history loaded back, and a webhook receiver. It comes from the `nextjs-tuwa-quasar` template of [Cosmos Playground](https://github.com/TuwaIO/cosmos-playground); `README.md` describes its features, environment variables and files.

Before changing TUWA code, read the TUWA integration guide for agents: https://raw.githubusercontent.com/TuwaIO/workflows/main/TUWA_AGENTS.md. It lists the packages and their import paths, working code for every part of this app, and the full list of rules.

## Commands

`pnpm dev`, `pnpm build`, `pnpm webhooks` (relays Quasar webhooks to localhost), `pnpm lint:fix`, `pnpm generate:solana` (after changing the Anchor IDL in `src/targets`).

## Rules

- Create the wagmi config, the Satellite adapters and the Pulsar store once, at module level, never inside components.
- Send blockchain writes through `executeTxAction` of the Pulsar store and read their status from the store.
- Refetch data a transaction changes (balances, lists) in `useTxFinished` (`@tuwaio/sdk/pulsar`) with the store's `subscribeTxFinished`: it also runs for a transaction restored after a page reload, which has lost the `onSuccess`, `onError` and `onReplaced` of `executeTxAction`. Keep those callbacks for reactions of the page that sent the transaction.
- Pass `siwx` only to `NovaConnectProvider`, with `getNonce`: the `/api/siwx` routes accept only nonces they issued. Throw `NovaSiwxServiceError` from `getNonce` and `verifier` when the server did not answer, as `askServer` does: Nova Connect disconnects the wallet after any other error.
- The Server Actions in `src/app/actions.ts` and `GET /api/webhooks/quasar` read the session from the cookie (`src/lib/session.ts`) and check `isSessionMatchingTarget`: a wallet sends and reads only what is its own. Keep that check in every new action and route.
- `onRemoteCreate` must throw when the sync fails, so Pulsar retries it. Import `preFlightTxCheck` from `@tuwaio/quasar-sdk/react`.
- `QUASAR_SECRET_KEY`, `QUASAR_WEBHOOK_SECRET` and `SIWX_DEMO_SIGNING_SECRET` are server-only: never read them in client code or give them a `NEXT_PUBLIC_` prefix.
- Verify webhooks with `verifyWebhook` of `@tuwaio/quasar-sdk` over the raw body, never with a signature check of your own: it also refuses a delivery sent more than 5 minutes ago.
- Never edit `src/programs/solanatest/generated`: regenerate it with `pnpm generate:solana`.
- Keep strict TypeScript without `any`; run `pnpm lint:fix` after changes.
