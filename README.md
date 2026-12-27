# Website

## Requirements

- Node.js 24.20.0 LTS (the version is pinned in `.node-version`)

This website is built using Docusaurus and served by an edge worker. Better Auth handles CorePass and Connect wallet sign-in (using `better-connect`, as in Kutt) and stores users and sessions in D1.

### Installation

```
$ yarn
```

### Local Development

```
$ yarn start
```

This command starts a local development server and opens up a browser window. Most changes are reflected live without having to restart the server.

To test authentication, copy `.dev.vars.example` to `.dev.vars`, add a Better Auth secret, then run:

```
npm run db:migrate:local
npm run dev:worker
```


Connect uses a wallet QR code or `connect://` link, then redeems the approved request into a Better Auth session. The initial D1 schema includes Connect tables and allows a missing legacy `issuer` on Better Auth accounts. Connect uses the public HTTPS request origin (no localhost, IP addresses, or explicit ports); use a public HTTPS development domain to test with a wallet. Local integration tests can override their localhost origin with `BETTER_AUTH_URL`.

All built-in Connect chains except Monero are enabled. The library's Monero verifier requires a Node WASM loader that cannot run in this worker runtime.

Account notification addresses are separate from sign-in identities and alias destinations. After registration, the portal suggests the email address shared by CorePass, if present. Users can edit it, save it, or skip the prompt. They can change or remove a saved address in settings.

To run the local authentication integration tests, apply local migrations and start `wrangler dev` on port 8787 with `BETTER_AUTH_URL=https://onion.email`, a test Better Auth secret. Run `node --test test/connect-auth.test.mjs`. Tests create wallet users in local D1 and cover signed approval, session creation, repeat login, replay rejection, cancellation.

### Build

```
$ yarn build
```

This command generates static content into the `build` directory and can be served using any static contents hosting service.

### Deployment

1. Use `onion-email-prod` for production and `onion-email-dev` for development and Worker Previews. Their IDs are configured in `wrangler.jsonc`; `env.dev` controls `--env dev`, while `previews` controls branch Previews. The production Worker is `onionemail-web` (currently also reachable at `onionemail-web.kvdata.workers.dev`); the development Worker deployed with `npm run deploy:worker:dev` is `onionemail-web-dev`. The `workers.dev` hostname of the production Worker does not select the development database. No `DEV` runtime flag is needed because Wrangler binds `DB` when each Worker or Preview is deployed. Passkeys belong to the hostname where they were created, so development and production need separate passkeys.
2. Generate `BETTER_AUTH_SECRET` with `openssl rand -base64 32`. Store separate values as Worker runtime secrets for Production, the `dev` Worker, and Previews Base. Keep each value stable after accounts or sessions are created. `BETTER_AUTH_URL` is set in `wrangler.jsonc` for production (`https://onion.email`) and the dedicated dev Worker (`https://onionemail-web-dev.kvdata.workers.dev`). Branch Previews leave it unset because their hostnames vary. WebAuthn uses the current request origin when it differs from the configured URL, so the production Worker's `workers.dev` URL remains testable before the custom domain is attached. Configure CorePay and CorePort using [Payment methods](docs/guide/payment-methods.md). Stripe and Gate Pay remain disabled.
3. If Stripe is enabled later, configure `https://onion.email/api/payments/stripe/webhook` for `checkout.session.completed`, `invoice.paid`, `invoice.payment_failed`, `customer.subscription.updated`, and `customer.subscription.deleted`. Enable the Stripe customer portal.
4. Run `npm run db:migrate:dev` and `npm run deploy:worker:dev` for development, or `npm run db:migrate:remote` and `npm run deploy:worker` for production. The inbound `email-worker` binds to both databases: only `dev@onion.email` uses development; all other recipients use production. `migrations/0001_portal_initial.sql` is a fresh-install schema; do not apply it to an existing portal database.

The initial schema includes the CorePass login tables. The asset routing also sends `/webauthn/data` and `/webauthn/restore/*` to the Worker. The CorePass app must reach those paths on the same HTTPS origin used for passkey registration.
CorePass must recognize `onion.email` and send the signed Core ID for this relying party. Sharing `userData.email` is optional. Older app builds only recognize `web-portal` relying-party IDs and cannot finish this registration flow.

The Better Auth secret should contain at least 32 random characters. Never commit `.dev.vars`.

### Destination verification for forwarding

The destination account uses `event.forward()` in the email gateway. Every forwarding mailbox must be registered and verified in that Cloudflare account. The portal's `EMAIL_ROUTING_ACCOUNT_ID` variable enables status checks before a new paid order or destination change. Store a separate `EMAIL_ROUTING_API_TOKEN` Worker secret on `onionemail-web` and `onionemail-web-dev`; the token needs only **Email Routing Addresses Read** and **Email Routing Addresses Write** on that account. Do not put the token in source control. If the account ID is configured but the secret or API is unavailable, the portal fails closed for new orders and destination changes.

The portal checks both current and previously verified address records via the Email Routing API. A previously verified address is reusable while it remains registered. Missing addresses can be registered through the verification popup, which sends the provider's verification email. Pending addresses are not emailed again automatically; the user can explicitly request a resend. Cloudflare may reject a resend made too soon with code `2025`, which the portal reports as a cooldown. The portal limits verification requests to five per account user and fifty total in 24 hours, with a ten-minute local cooldown per address. Migration `0009_destination_verification.sql` provides the rate-limit table. Existing alias destinations show their current verification status in the account area.

The gateway forwards incoming `name+tag@onion.email` to the verified base destination unless that paid alias has a specific subaddress route. A route can use the same or another verified destination, and inherits the base alias's paid time and sender checks. Migration `0010_subaddress_routes.sql` stores these free routes and deletes them with the base alias. An enabled `preservePlus` option keeps the full incoming recipient in `X-Forwarded-To`; no tag is appended to the destination mailbox automatically.

Each paid alias costs US$10 per month. CorePay supports recurring payments and CorePort supports prepaid months; Stripe and Gate Pay are disabled. The account page only shows enabled and configured methods. Existing paid time is retained, and payment webhooks remain available for existing obligations. See [Payment methods](docs/guide/payment-methods.md) for provider-specific behavior.

Existing KV redirections are migrated to D1 manually. The KV namespace can be retained for rollback, but neither application reads it after cutover.

### CorePass sign-in and recovery

CorePass appears first on the login screen. A new user starts with an anonymous Better Auth session, creates a CorePass passkey, then approves the signed Core ID request in CorePass. The account is available after the Core ID is verified. The Worker stores the Core ID needed for account recovery, discards other CorePass profile fields, and uses a service placeholder instead of a personal email address. Connect remains a separate sign-in method.

The existing `account_notification` row holds the optional registration suggestion with `dismissed = 0`. Only a saved address with `dismissed = 1` can receive account notices. Skipping clears the address. Unconfirmed suggestions expire after ten minutes and the hourly job removes them.

For a lost passkey, **Recover account** creates a short-lived challenge. The user scans its QR code or opens CorePass, approves the signed restore request, and registers a replacement passkey. Existing passkeys are revoked after the replacement succeeds. An unverified registration session cannot access aliases or billing.

CorePass accounts have no deliverable login email. Alias expiry notices are sent to the alias's destination mailbox, and Stripe collects a billing address at Checkout. See [CorePass login and recovery](docs/guide/corepass-login.md) for the user flow.

### Core ID email headers

The inbound email worker checks the format and checksum of an optional `X-Coreid` header before whitelist processing. It does not verify `X-Coreid-Proof`; recipient clients must do that. See [Core ID Email Verification](docs/guide/coreid-email-verification.md).

### Sender whitelist preference

Each redirection offers **Default whitelist**, **Off**, and **Custom** modes for onboarding and provider verification codes. Custom mode selects one of its owner's named lists, managed in the account area. The public list and behavior are documented in [Whitelisted senders](docs/guide/whitelisted-senders.md).

Migration `0002_named_whitelists.sql` adds up to 10 lists per account and up to 100 entries, including 10 regex patterns, per list. Existing custom entries and alias selections are migrated into **My whitelist**; extra regex patterns are preserved in additional imported lists.

Each alias has a `requireSignature` setting that defaults to `false`. Owners can change it in the redirection form; omitted API updates preserve the saved value. The inbound worker rejects unsigned messages for aliases that require a signature, except whitelisted senders. Its check detects signature structure but does not cryptographically verify the sender's key.

The redirection API accepts `whitelistMode: "default" | "off" | "custom"` and requires an owned `whitelistId` for Custom mode. Omitting the mode on creation defaults to `default`; omitting it on update preserves the saved mode. The legacy `allowWhitelist` boolean remains supported for older clients. Authenticated `/api/whitelists` lists and creates named lists; `/api/whitelists/:id` renames and deletes them; `/api/whitelists/:id/entries` lists and adds entries; `/api/whitelists/:id/entries/:entryId` deletes entries. Add requests contain `kind` (`email` or `regex`) and `value`. User IDs come from the session, never the request body.

Patterns use RE2JS for full-address, case-insensitive matching. The form and API validate syntax and cap the compiled program at 128 instructions; the inbound worker enforces the same limit for stored patterns. Run `node --test test/redirection-whitelist.test.mjs` to check the migrations, modes, validation, ownership, and limits against isolated SQLite.

### Alias restrictions and expiry notifications

Operational aliases such as `admin`, `user`, `noreply`, `postmaster`, `security`, and `notifications@onion.email`, placeholder names such as `name` and `username`, and personal pronouns such as `you`, `me`, and `their` are reserved. They cannot be created, assigned through an edit, or used to start a new payment order, including when a reserved alias already exists in D1. `info@onion.email` is explicitly allowed as an exception.

The portal worker runs the hourly expiry-notification job and sends notices through the email service. The separate `email-worker` project is limited to inbound email validation and forwarding.

Aliases can be sponsored manually in D1. Set `sponsored = 1` and `sponsored_level = 1` for **Free sponsored**, or `sponsored_level = 2` for **Early adopter**. Level 3 is reserved for a future sponsorship type. Sponsored aliases stay active without payment, cannot be added to checkout, and do not receive expiry notifications.

### Legacy Docusaurus deployment

Using SSH:

```
$ USE_SSH=true yarn deploy
```

Not using SSH:

```
$ GIT_USER=<Your GitHub username> yarn deploy
```

If you are using GitHub pages for hosting, this command is a convenient way to build the website and push to the `gh-pages` branch.
