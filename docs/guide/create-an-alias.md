---
sidebar_position: 1
---

# Create an alias

An Onion Email alias is a public receiving address that forwards accepted mail to your private destination. You create and manage it in your [account](/account); your destination provider does not need a forwarding rule.

## Set up your address

1. Sign in to your [Onion Email account](/account) and select **Order new alias**.
2. Choose an available, plain `@onion.email` address, such as `firstname.lastname@onion.email`. The alias itself cannot contain `+`. Operational names such as `admin`, `postmaster`, and `notifications`, placeholders such as `name` and `username`, and pronouns such as `you`, `me`, and `their` are reserved and cannot be ordered.
3. Enter the plain destination address that should receive accepted mail. It cannot contain `+` and must be different from the alias.
4. Choose whether to keep the `+` tag in the forwarding header, require an email signature, or use the **Default**, **Off**, or **Custom** [sender whitelist](whitelisted-senders.md). Signing is optional by default. A matching whitelisted sender bypasses the normal checks.
5. Continue to payment with CorePay (recurring or one-time) or CorePort (one-time). The address is not held during checkout. The first verified payment to claim it creates the alias and starts delivery. If another payment gets the address first, return to **Order new alias** to choose a different address for your paid order. Sponsored aliases are active without payment.

The destination must be verified before payment or a destination change. The portal checks its status and can request a verification email for a new address. Open the link and return to check again. An address verified earlier is accepted while it remains registered. Until verification is complete, the service cannot forward messages to it. The sender normally needs your OpenPGP public key to encrypt a message you can read. See [How to send encrypted email](/docs/send).

## Plus addressing

When subaddressing is enabled for the domain, add a tag before `@onion.email` without creating another alias:

```text
first.last+shopping@onion.email
first.last+newsletters@onion.email
```

Both addresses use the settings and paid time of `first.last@onion.email`. By default they forward to its verified base destination, such as `private@example.com`. In **Subaddresses** on the alias page, you can add a specific tag and forward it to the same or another verified mailbox without another payment. If **Keep + tag in forwarding header** is enabled, `X-Forwarded-To` contains the complete tagged Onion Email address. Otherwise, that header contains only the base alias. A dedicated routing rule for an exact plus address can take precedence over the base alias.

The encryption and signature settings also apply to plus-address variants. Whitelisted senders can bypass these checks when that alias uses Default or Custom mode.

## Change or remove an alias

Use **Edit** in your account to change the destination or preferences. Changes to an active alias take effect immediately. Cancel CorePay automatic renewal with the payment provider. If payment expires, delivery pauses immediately; you have seven days of grace and seven more days of retention to renew before deletion. Removing an alias ends any remaining paid time. See [payment reminders and deletion](payment-reminders.md) to understand when unpaid aliases are removed.
