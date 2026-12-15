---
sidebar_position: 2
---

# Core ID

A Core ID is a 44-character [CIP-100 ICAN address](https://cip.coreblockchain.net/cip/cbc/cip-100/). You can create one with CorePass. Onion Email accepts the mainnet (`CB`), Devín testnet (`AB`), and private-network (`CE`) prefixes defined by CIP-100.

If an email has an `X-Coreid` header, the gateway checks its length, characters, network prefix, and MOD-97 checksum. An invalid address is rejected with `Invalid core id in header. [E:400.1.1]`. An email without a Core ID header follows the normal mail rules. The gateway does not infer a Core ID from sender names, email addresses, or `+{coreid}` tags.

**This is an address check, not an identity check.** The gateway does not verify `X-Coreid-Proof`, ownership of the Core ID, the OpenPGP key binding, or the individual message signature. It forwards a valid header and any proof unchanged. A recipient client must perform those checks before displaying a verified identity.

For header creation and the proposed client-side proof protocol, see [Core ID Email Verification](/docs/guide/coreid-email-verification). To add a header in MailMate, see [MailMate client](/docs/guide/mailmate-client).
