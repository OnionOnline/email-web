---
title: Payment methods
---

Each paid alias costs **US$10 per month**. CorePay recurring payments and CorePort one-time payments are enabled when their merchant settings are configured. Stripe and Gate Pay remain disabled.

| Method | Payment | Account flow |
| --- | --- | --- |
| Stripe | Monthly subscription | Stripe Checkout; manage or cancel through Stripe's customer portal. |
| CorePay | Monthly recurring payment | Pay in USD through CorePay's digitized asset flow; renewal events credit one month each. Manage or cancel the payment with the recurring payment provider. |
| CorePort | One-time payment | Choose 1, 2, 3, 6, 12, or 24 months and pay once through `https://coreport.net`. Each confirmed payment adds that many calendar months to the alias expiration date. |
| Crypto Payment (Gate Pay) | One-time USDT payment | Choose 1, 2, 3, 6, 12, or 24 months and pay **10 USDT per month** through Gate Pay. A confirmed payment adds those calendar months to the alias expiration date. |

The methods can be enabled independently. CorePay and CorePort are enabled in both portal environments; Stripe and Gate Pay are disabled. `GET /api/payment-methods` reports methods that are both enabled and configured. Payment creation endpoints check the same flags. Webhooks remain active for existing payments after a method is disabled.

## Configuration

Apply `migrations/0001_portal_initial.sql` to a new, empty shared D1 database before deploying the updated Worker. Set Worker secrets with `npx wrangler secret put NAME`; use `.dev.vars` for local development. Never commit merchant IDs, signing keys, or Stripe credentials.

Set `COREPAY_MERCHANT_CORE_ID` and `COREPORT_MERCHANT_CORE_ID` separately on the production Worker and the `dev` environment. The two enabled methods appear in the account only after their required merchant IDs are present. CorePay and CorePort must publish their current webhook verification keys at `/.well-known/jwks.json` on their respective service origins.

| Variable | Purpose |
| --- | --- |
| `STRIPE_ENABLED` | Set `true` to offer Stripe subscriptions when configured. Defaults to `false`. |
| `STRIPE_SECRET_KEY`, `STRIPE_PRICE_ID`, `STRIPE_WEBHOOK_SECRET` | Stripe billing and webhook verification. The Price must be active, USD $10 per month. |
| `COREPAY_ENABLED` | Set `true` to offer recurring CorePay links. Defaults to `false`. |
| `COREPAY_MERCHANT_CORE_ID` | Core ID receiving CorePay payments. |
| `COREPAY_BASE_URL` | Optional HTTPS origin override for checkout and webhook JWKS; defaults to `https://corepay.money`. |
| `COREPORT_ENABLED` | Set `true` to offer one-time CorePort payments. Defaults to `false`. |
| `COREPORT_MERCHANT_CORE_ID` | Separate Core ID receiving CorePort payments. |
| `COREPORT_BASE_URL` | Optional HTTPS origin override for checkout and webhook JWKS; defaults to `https://coreport.net`. |
| `GATEPAY_ENABLED` | Set `true` to offer Crypto Payment. Defaults to `false`. |
| `GATEPAY_CLIENT_ID` | Gate Pay merchant application Client ID. |
| `GATEPAY_API_SECRET` | Gate Pay **Payment API Secret Key**. Store as a Worker secret. Do not use the Authorize API key. |
| `GATEPAY_CHAIN` | Gate Pay supported USDT chain, for example `ETH`. |
| `GATEPAY_FULL_CURR_TYPE` | Matching Gate Pay currency and chain code, for example `USDT_ETH`. |
| `GATEPAY_API_BASE_URL` | Optional Gate Pay API origin; defaults to `https://openplatform.gateapi.io`. |

CorePay receives `currency=USD`, `digitize=1`, `rc=m`, the merchant Core ID, a payment intent, and the Onion Email webhook URL. The Worker verifies its EdDSA webhook signature against `https://corepay.money/.well-known/jwks.json` by default and refreshes keys when a new key ID appears. Each completed recurring payment must carry a **unique `transactionId`** in the signed merchant webhook. The `generator` project has the corresponding `/api/v1/data` change; its upstream payment provider must also supply a unique transaction ID for each charge. Deploy and verify both sides before enabling CorePay. Without that reference, Onion Email rejects the payment event because it cannot distinguish a renewal from a webhook retry.

CorePort receives `currency=USD`, `settle=USDX`, a strict amount of US$10 times the selected month count, the one-time merchant Core ID, and a private payment order reference. The Worker fetches CorePort's public ES256 keys from `/.well-known/jwks.json`, refreshes them when a new key ID appears, and checks the signature, order, recipient, amount, and asset before crediting months. If the key endpoint is unavailable or invalid, the webhook is rejected and the alias is not credited. A repeat webhook does not extend the alias again.

Gate Pay creates a checkout order in **USDT**, using the same numeric price as USD: US$10 becomes **10 USDT**; six months cost **60 USDT**. There is no exchange rate calculation or automatic renewal. Create a Gate Pay merchant application, obtain its Client ID and Payment API Secret Key, and select a USDT `chain` and matching `fullCurrType` from Gate Pay's supported network APIs. Set the four values above and then set `GATEPAY_ENABLED=true`. Register this production callback URL in the Gate Pay merchant system:

```text
https://onion.email/api/payments/gatepay/webhook
```

For a staging domain, replace `onion.email` with that domain. Gate Pay signs callbacks with HMAC-SHA512. The Worker verifies the signature and its five-minute timestamp window, merchant, order, USDT amount, and Gate Pay's paid order query before adding months. Repeated callbacks do not add months again. A successful checkout return alone does not activate the alias. Test with a real small order before enabling the payment method for users.

Stripe receives the existing webhook at `/api/payments/stripe/webhook`. CorePay sends signed events to `/api/payments/corepay/webhook`; CorePort sends signed events to `/api/payments/coreport/webhook`; Gate Pay sends signed events to `/api/payments/gatepay/webhook`. Payment return pages do not activate an alias: activation happens only after the verified webhook.

Do not remove an alias with an active CorePay mandate until it has been canceled with the payment provider. Removing an alias cannot cancel an external recurring authorization.
