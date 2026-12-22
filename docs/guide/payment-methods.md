---
title: Payment methods
---

Each paid alias costs **US$10 per 30 days**. CorePay recurring and one-time payments and CorePort one-time payments are enabled when their merchant settings are configured. Gate Pay remains disabled.

One-time checkout charges **US$100 for 12 periods (360 days)** or **US$190 for 24 periods (720 days)**. Other durations cost US$10 per 30-day period. Choosing an address and opening checkout does not reserve it. The first verified payment to claim an available address creates the alias. If another payment claims the address first, your paid order remains available in **Order new alias** so you can select a different address without paying again.

| Method | Payment | Account flow |
| --- | --- | --- |
| CorePay | Recurring every 30 days or one-time payment | Pay in USD through CorePay's digitized asset flow; renewal events credit 30 days each. Manage or cancel the payment with the recurring payment provider. |
| CorePort | One-time payment | Choose 1, 2, 3, 6, 12, or 24 periods of 30 days and pay once through `https://coreport.net`. Each confirmed payment adds that many 30-day periods to the alias expiration date. |
| Crypto Payment (Gate Pay) | One-time USDT payment | Choose 1, 2, 3, 6, 12, or 24 periods of 30 days and pay **10 USDT per 30 days** through Gate Pay. A confirmed payment adds those 30-day periods to the alias expiration date. |

The methods can be enabled independently. CorePay and CorePort are enabled in both portal environments; Gate Pay is disabled. `GET /api/payment-methods` reports methods that are both enabled and configured. Payment creation endpoints check the same flags. Webhooks remain active for existing payments after a method is disabled.

## Configuration

Apply the migrations in order to a new, empty shared D1 database before deploying the updated Worker. Store secrets in Worker secrets; use `.dev.vars` for local development. The merchant Core IDs are public receiving addresses and are configured as Wrangler variables.

Production, Preview, and `dev` use `CB675FFBDBB79C60F695C9F5B9DF2EC16FB8171EE13D` for CorePay and `CB147899FE017F4F5EB97D5E1E25A06E2F12DCB9EE01` for CorePort. The two enabled methods appear in the account only after their required merchant IDs are present. CorePay and CorePort publish their current webhook verification keys at `/.well-known/jwks.json` on their respective service origins.

| Variable | Purpose |
| --- | --- |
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

Recurring CorePay receives `currency=USD`, `digitize=1`, `rc=30d`, the merchant Core ID, a payment intent, and the Onion Email webhook URL. The Worker checks those fields in CorePay's returned payment link. It verifies the EdDSA webhook signature against `https://corepay.money/.well-known/jwks.json` by default and refreshes keys when a new key ID appears. Each completed recurring payment must carry a **unique `transactionId`** in the signed merchant webhook. The `generator` project has the corresponding `/api/v1/data` change; its upstream payment provider must also supply a unique transaction ID for each charge. Without that reference, Onion Email rejects the payment event because it cannot distinguish a renewal from a webhook retry.

One-time CorePay omits `rc`, charges the selected duration's price, and credits the selected number of 30-day periods after a verified webhook. CorePort receives `currency=USD`, `settle=USDX`, the exact price for the selected duration, the one-time merchant Core ID, and a private payment order reference. It is not a recurring payment. The Worker fetches CorePort's public ES256 keys from `/.well-known/jwks.json`, refreshes them when a new key ID appears, and checks the signature, order, recipient, and received USDX amount before crediting 30-day periods. For PayTo payments it checks the merchant's `netAmount` and `paidCurrency`, not the payer's gross amount. If the key endpoint is unavailable or invalid, the webhook is rejected and the alias is not credited. A repeat webhook does not extend the alias again.

Gate Pay creates a checkout order in **USDT**, using the same numeric price as USD: US$10 becomes **10 USDT**; 12 periods cost **100 USDT** and 24 cost **190 USDT**. There is no exchange rate calculation or automatic renewal. Create a Gate Pay merchant application, obtain its Client ID and Payment API Secret Key, and select a USDT `chain` and matching `fullCurrType` from Gate Pay's supported network APIs. Set the four values above and then set `GATEPAY_ENABLED=true`. Register this production callback URL in the Gate Pay merchant system:

```text
https://onion.email/api/payments/gatepay/webhook
```

For a staging domain, replace `onion.email` with that domain. Gate Pay signs callbacks with HMAC-SHA512. The Worker verifies the signature and its five-minute timestamp window, merchant, order, USDT amount, and Gate Pay's paid order query before adding 30-day periods. Repeated callbacks do not add months again. A successful checkout return alone does not activate the alias. Test with a real small order before enabling the payment method for users.

Orders and CorePay subscriptions created before the 30-day change retain their original calendar-month terms. New orders and subscriptions use fixed 30-day periods. Existing alias expiry timestamps are not reduced.

CorePay sends signed events to `/api/payments/corepay/webhook`; CorePort sends signed events to `/api/payments/coreport/webhook`; Gate Pay sends signed events to `/api/payments/gatepay/webhook`. Payment return pages do not activate an alias: activation happens only after the verified webhook.

Do not remove an alias with an active CorePay mandate until it has been canceled with the payment provider. Removing an alias cannot cancel an external recurring authorization.
