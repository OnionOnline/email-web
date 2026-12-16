---
sidebar_position: 1
---

# Create an alias

An Onion Email alias is a public receiving address that forwards accepted mail to your private destination. You create and manage it in your [account](/account); your destination provider does not need a forwarding rule.

## Set up your address

1. Sign in to your [Onion Email account](/account) and select **New redirection**.
2. Choose an available, plain `@onion.email` address, such as `firstname.lastname@onion.email`. The alias itself cannot contain `+`. Operational names such as `admin`, `postmaster`, and `notifications`, placeholders such as `name` and `username`, and pronouns such as `you`, `me`, and `their` are reserved and cannot be ordered.
3. Enter the plain destination address that should receive accepted mail. It cannot contain `+` and must be different from the alias.
4. Choose whether to **Forward + addressing**, require an email signature, or use the **Default**, **Off**, or **Custom** [sender whitelist](whitelisted-senders.md). Signing is optional by default. A matching whitelisted sender bypasses the normal checks.
5. Create the alias and complete Stripe Checkout for its $10 monthly subscription. A paid alias starts receiving mail when the first payment is confirmed. Sponsored aliases are active without payment. If you have remaining prepaid time from an earlier purchase, Stripe begins monthly charges after that time ends.

The destination must be registered and verified for delivery. The portal does not do this automatically. Contact Onion Email support if your address has not been registered, then complete the verification email you receive. Until verification is complete, the service cannot forward messages to it. The sender normally needs your OpenPGP public key to encrypt a message you can read. See [How to send encrypted email](/docs/send).

## Plus addressing

When subaddressing is enabled for the domain, add a tag before `@onion.email` without creating another alias:

```text
first.last+shopping@onion.email
first.last+newsletters@onion.email
```

Both addresses use the settings of `first.last@onion.email`. The service records the complete incoming address in an `X-Forwarded-To` header. If **Forward + addressing** is enabled, it attempts to send `first.last+shopping@onion.email` to `private+shopping@example.com`; otherwise, it sends to your plain destination address. The tagged destination must be verified for delivery. A dedicated routing rule for an exact plus address can take precedence over the base alias.

The encryption and signature settings also apply to plus-address variants. Whitelisted senders can bypass these checks when that alias uses Default or Custom mode.

## Change or remove an alias

Use **Edit** in your account to change the destination or preferences. Changes to an active alias take effect immediately. Use **Manage billing** to update your payment method or cancel automatic renewal. Cancellation keeps the alias active through its paid period. If a monthly renewal fails, a previously paid alias remains active for a 5-day grace period. Removing an alias cancels its subscription immediately and ends any remaining paid time. See [payment reminders and deletion](payment-reminders.md) to understand when unpaid aliases are removed.
