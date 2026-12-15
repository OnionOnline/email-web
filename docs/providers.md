---
sidebar_position: 3
---

# Destination email providers

Onion Email forwards accepted messages to an existing email address. You can use a destination mailbox at any provider that can receive forwarded mail and is verified for delivery through Onion Email. You do not need to configure a forwarding rule at that provider to receive messages from your Onion Email alias.

If you want to compose encrypted messages in a browser, see the [Onion Email extension guide](/docs/guide/browser-extension) and its [supported webmail providers](/docs/guide/webmail-providers). That list describes sending in webmail, not where you can receive forwarded messages.

## Receiving setup

1. Receive mail at the destination address you enter in your [Onion Email account](/account).
2. Ask Onion Email support to register your destination if it has not been arranged, then complete the verification email you receive. The portal does not register or verify the address for you. The service cannot forward to an unverified destination.
3. Let you open encrypted messages in a compatible OpenPGP app if you want to read their contents. The forwarding service does not decrypt them for you.

The portal accepts plain destination email addresses without `+` tags. If you want `name+tag@onion.email` to reach `private+tag@example.com`, enable **Forward + addressing** on that alias. The service then tries to forward to the tagged destination, which must also be verified for delivery. Otherwise, it forwards to the plain destination address.

## Sending from an Onion Email address

Receiving through Onion Email does not automatically let you send *from* `@onion.email`. That depends on whether your outgoing email provider lets you use the address as a sender identity and complete its verification steps. Those steps are separate from Onion Email's inbound redirection. See [Create an alias](/docs/guide/create-an-alias) for the receiving setup and [Send encrypted email](/docs/send) for sending **to** an Onion Email address.
