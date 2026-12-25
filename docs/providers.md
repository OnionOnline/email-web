---
sidebar_position: 3
---

# Destination email providers

Onion Email forwards accepted messages to an existing email address. You can use a destination mailbox at any provider that can receive forwarded mail and is verified for delivery through Onion Email. You do not need to configure a forwarding rule at that provider to receive messages from your Onion Email alias.

If you want to compose encrypted messages in a browser, see the [Onion Email extension guide](/docs/guide/browser-extension) and its [supported webmail providers](/docs/guide/webmail-providers). That list describes sending in webmail, not where you can receive forwarded messages.

## Receiving setup

1. Receive mail at the destination address you enter in your [Onion Email account](/account).
2. The portal checks whether your destination is verified. For a new address, request a verification email in the portal and open the link it contains. An address verified earlier can be reused while it remains registered. The service cannot forward to an unverified destination.
3. Let you open encrypted messages in a compatible OpenPGP app if you want to read their contents. The forwarding service does not decrypt them for you.

The portal accepts plain destination email addresses without `+` tags. Mail to `name+tag@onion.email` uses the verified base destination unless you add an explicit subaddress route under that alias. A route can use the same mailbox or another verified mailbox. Enable **Keep + tag in forwarding header** if you want the complete Onion Email recipient in `X-Forwarded-To`.

## Sending from an Onion Email address

Receiving through Onion Email does not automatically let you send *from* `@onion.email`. That depends on whether your outgoing email provider lets you use the address as a sender identity and complete its verification steps. Those steps are separate from Onion Email's inbound redirection. See [Create an alias](/docs/guide/create-an-alias) for the receiving setup and [Send encrypted email](/docs/send) for sending **to** an Onion Email address.
