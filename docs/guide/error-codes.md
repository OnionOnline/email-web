---
sidebar_position: 7
---

# Error codes

When Onion Email declines a message, the rejection reason begins with a stable code in this format:

```text
E:status.category.case
```

- `status` describes the result using an HTTP-style status number.
- `category` groups errors from the email gateway. The current gateway category is `1`.
- `case` identifies the exact failure path.

## Supported codes

| Code | Meaning | What to do |
| --- | --- | --- |
| `E:400.1.1` | The supplied Core ID is invalid. | Correct or remove the optional Core ID and send the message again. |
| `E:404.1.1` | The recipient alias was not found while processing an approved service sender. | Check the `@onion.email` recipient address. The alias may be incorrect, expired, or removed. |
| `E:404.1.2` | The recipient alias was not found during normal encrypted-message processing. | Check the `@onion.email` recipient address. The alias may be incorrect, expired, or removed. |
| `E:406.1.1` | The message does not satisfy the recipient's OpenPGP/GPG encryption requirement. | Find the recipient's public key, encrypt the message, and try again. Public keys may be available from [keys.openpgp.org](https://keys.openpgp.org). |
| `E:406.1.3` | A required OpenPGP/GPG signature was not found. | Sign the message with the sender's private key and try again. |
| `E:500.1.1` | The gateway could not resolve the recipient alias for an approved service sender. | Try again later. If the error continues, contact Onion Email support and include the complete code. |
| `E:500.1.2` | The gateway could not resolve the recipient alias during normal processing. | Try again later. If the error continues, contact Onion Email support and include the complete code. |
| `E:500.1.3` | The gateway resolved the alias but could not forward the message. | Try again later. If the error continues, contact Onion Email support and include the complete code. |

Codes beginning with `E:4` normally require the sender to correct the recipient, identity, encryption, or signature. Codes beginning with `E:5` indicate a temporary service-side failure and may succeed when retried later.
