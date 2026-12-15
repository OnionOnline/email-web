---
sidebar_position: 7
---

# Error codes

When the email worker rejects a message, its response ends with a code in this format:

```text
E:status.category.case
```

- `status` is an HTTP-style number in the code; the rejection is sent during email delivery.
- `category` is `1` for these email worker errors.
- `case` identifies the worker path that rejected the message.

## Supported codes

| Code | Rejection reason sent by the worker | When it happens | What to do |
| --- | --- | --- | --- |
| `E:400.1.1` | `Invalid core id in header.` | `X-Coreid` fails the CIP-100 format, supported-prefix, or checksum check; or `X-Coreid-Proof` is present without `X-Coreid`. | Correct the full Core ID address or remove both headers and resend. |
| `E:404.1.1` | `Recipient alias not found.` | No active alias exists, while the service-wide whitelist check is enabled. This does **not** mean the sender was whitelisted. | Check the `@onion.email` address. The alias may be incorrect, expired, or removed. |
| `E:404.1.2` | `Recipient alias not found.` | No active alias exists, while the service-wide whitelist check is disabled. | Check the `@onion.email` address. The alias may be incorrect, expired, or removed. |
| `E:406.1.1` | `OpenPGP/GPG encryption is required. Encrypt the message and try again.` | Encryption enforcement is enabled and the message is neither accepted encrypted MIME nor a recognized inline PGP/GPG message. A [whitelisted sender](/docs/guide/whitelisted-senders) bypasses this check. | Encrypt with the recipient's public key and resend. See [How to send encrypted email](/docs/send). |
| `E:406.1.3` | `This message was rejected because it was not signed. Sign the message and try again. For steps on how to send email, visit https://onion.email/docs/send.` | The alias requires a signature, but the worker does not detect its expected signature structure. A whitelisted sender bypasses this check. | Use a supported signed format and resend. See [How to send encrypted email](/docs/send). |
| `E:500.1.1` | `Could not resolve the recipient alias.` | Whitelist processing failed, including a custom-list lookup or forwarding a matched whitelisted message. The wording is the worker's current generic rejection text. | Try again later; if it continues, contact support with the code. |
| `E:500.1.2` | `Could not resolve the recipient alias.` | The initial active-alias database lookup failed, regardless of sender or whitelist mode. | Try again later; if it continues, contact support with the code. |
| `E:500.1.3` | `Could not forward the message.` | The normal forwarding call failed after the checks passed. | Try again later; if it continues, contact support with the code. |

The signature check detects structure; it does **not** cryptographically verify the sender's key. With encryption enforcement on, the worker looks for a `.asc` signature part or attachment. With encryption enforcement off, it looks for `multipart/signed` in the message's `Content-Type`. A signature inside pasted encrypted text may not be recognized.

Codes beginning with `E:4` normally require the sender to correct the address, Core ID, encryption, or signature. Codes beginning with `E:5` describe a worker-side lookup or forwarding failure and may succeed when retried later.
