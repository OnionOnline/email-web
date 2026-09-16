# Website

## Requirements

- Node.js 24.20.0 LTS (the version is pinned in `.node-version`)

This website is built using Docusaurus and is served by a Cloudflare Worker. Better Auth handles Google and Connect wallet sign-in (using `better-connect`, as in Kutt) and stores users and sessions in D1.

### Installation

```
$ yarn
```

### Local Development

```
$ yarn start
```

This command starts a local development server and opens up a browser window. Most changes are reflected live without having to restart the server.

To test authentication, copy `.dev.vars.example` to `.dev.vars`, add Google OAuth credentials, then run:

```
npm run db:migrate:local
npm run dev:worker
```

The local Worker is available at `http://localhost:8787`. Add `http://localhost:8787/api/auth/callback/google` to the Google OAuth client's authorized redirect URIs.

Connect uses a wallet QR code or `connect://` link, then redeems the approved request into a Better Auth session. Apply migrations `0006_better_connect.sql` and `0007_better_auth_account_compat.sql` with the other D1 migrations before deploying. The latter preserves existing account data while making the legacy `issuer` column optional for Better Auth 1.7.5. Connect requires `BETTER_AUTH_URL` to match the public HTTPS origin (no localhost, IP addresses, or explicit ports); use a public HTTPS development domain to test with a wallet. For local Google testing, set `BETTER_AUTH_URL=http://localhost:8787` in `.dev.vars`.

All built-in Connect chains except Monero are enabled. The library's Monero verifier requires a Node WASM loader that cannot run in Cloudflare Workers.

Wallet accounts are separate from Google accounts. Connect does not link identities by email. Wallet users' expiry reminders go to each alias's destination address, since their authentication identity has no deliverable email address.

To run the local authentication integration tests, apply local migrations and start `wrangler dev` on port 8787 with `BETTER_AUTH_URL=https://onion.email`, a test Better Auth secret, and Google credentials (dummy values suffice to test OAuth initiation). Run `node --test test/connect-auth.test.mjs`. Tests create wallet users in local D1 and cover signed approval, session creation, repeat login, replay rejection, cancellation, and Google OAuth initiation.

### Build

```
$ yarn build
```

This command generates static content into the `build` directory and can be served using any static contents hosting service.

### Deployment

1. Create the database with `npx wrangler d1 create onion-email-auth` and replace the placeholder `database_id` in `wrangler.jsonc`.
2. Store `BETTER_AUTH_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `COREPORT_RECEIVER_CORE_ID` using `npx wrangler secret put NAME`.
3. Add `https://onion.email/api/auth/callback/google` to the Google OAuth client's authorized redirect URIs.
4. Run `npm run db:migrate:remote`, then `npm run deploy:worker`.

The Better Auth secret should contain at least 32 random characters. Never commit `.dev.vars`.

`COREPORT_RECEIVER_CORE_ID` is the Onion Email merchant Core ID. The payment webhook verifies ES256 signatures against Coreport's fixed `/.well-known/jwks.json` endpoint and rejects unsigned, incorrectly signed, underpaid, or wrong-currency completion events.

Existing KV redirections are migrated to D1 manually. The KV namespace can be retained for rollback, but neither application reads it after cutover.

### Alias restrictions and expiry notifications

Operational aliases such as `admin`, `user`, `noreply`, `postmaster`, and `security` are reserved and cannot be created or assigned through the portal. `info@onion.email` is explicitly allowed as an exception.

The portal Worker runs the hourly expiry-notification Cron Trigger and sends notices through Cloudflare Email Sending. The separate `email-worker` project is limited to inbound email validation and forwarding.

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
