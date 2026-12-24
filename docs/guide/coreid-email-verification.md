---
sidebar_position: 3
---

# Core ID Email Verification

Core ID email verification is a **project-defined protocol** for linking a Core Blockchain address to an OpenPGP primary key. The Onion Email gateway currently checks only the Core ID address. **It does not verify the proof.** A recipient client must do that before displaying a verified identity.

## Headers

Add these headers to an outgoing email:

```text
X-Coreid: CB54…
X-Coreid-Proof: BASE64_PROOF
```

`CB54…` is illustrative. Use a complete 44-character ICAN address in machine form, without spaces. The proof may explicitly declare the protocol version:

```text
X-Coreid: CB54…
X-Coreid-Proof: v=1; BASE64_PROOF
```

An omitted version means version 1. A client must reject malformed or unsupported versions without falling back to version 1. Header names are case-insensitive, and normal RFC 5322 folding is permitted. A client should reject duplicate or oversized identity headers. No extra fingerprint or Core public-key header is needed.

The gateway accepts a valid `X-Coreid` with or without a proof. A proof without `X-Coreid` is rejected as an invalid Core ID header. The gateway does **not** parse or verify the proof and does not add `X-Coreid-Verified` or another trust marker.

To send the address header today, copy your complete Core ID from CorePass into a custom `X-Coreid` header in your mail app. Do not copy the shortened examples on this page. [MailMate header settings](/docs/guide/mailmate-client) give one client-specific method. You may send the address without a proof, but recipients must display it as **unverified**. Add `X-Coreid-Proof` only when a compatible signing client can create the protocol value and a receiving client can verify it.

## Address check performed by the gateway

The worker accepts the [CIP-100](https://cip.coreblockchain.net/cip/cbc/cip-100/) prefixes `CB` (mainnet), `AB` (Devín testnet), and `CE` (private/enterprise). The address must be exactly 44 characters: two prefix letters, two decimal checksum digits, and 40 hexadecimal BCAN characters. Case is ignored. The worker moves the first four characters to the end, expands hexadecimal letters to decimal values (`A=10` through `F=15`), and requires the resulting number modulo 97 to equal 1. Invalid addresses produce `Invalid core id in header. [E:400.1.1]`, including for whitelisted senders.

A correct checksum detects many typing mistakes. It does **not** show that the sender controls the address.

## Proposed version 1 binding

Version 1 binds the Core ID to the full **primary** OpenPGP public-key fingerprint. Construct these exact UTF-8 bytes, without a BOM or trailing newline:

```text
COREID-OPENPGP-V1
<OPENPGP_PRIMARY_KEY_FINGERPRINT>
```

The separator is one LF byte (`0A`). Replace the placeholder with uppercase hexadecimal for the full primary fingerprint, without spaces or colons. Derive it from the actual OpenPGP public certificate; do not trust a fingerprint copied from an email header. An updated certificate with the same primary key retains its fingerprint. Rotating the primary key requires a new proof.

The intended proof contains a Core public key and signature so verification can run offline. **Its binary layout and Core wallet signing operation are not finalized or interoperably tested.** Core uses Ed448 under [CIP-98](https://cip.coreblockchain.net/cip/core/cip-98/), but a wallet may apply message framing that a verifier must reproduce exactly. Until client support and reproducible Core signing vectors are published, `BASE64_PROOF` is a placeholder rather than a value users can safely generate with a generic Ed448 command.

## Creating and checking a proof

1. Generate a Core ID and obtain the corresponding Core public key from a signer that can sign the version 1 binding message.
2. Export the OpenPGP **public** certificate used for email. Calculate its full primary fingerprint locally.
3. Build the canonical message above. Ask the Core signer to sign those exact bytes. Keep its public key and signature. Once the proof encoding is standardized and supported by a client, encode them into `X-Coreid-Proof` and add it alongside `X-Coreid` in your mail app. [MailMate header settings](/docs/guide/mailmate-client) show where to configure custom headers.
4. On receipt, the client validates the ICAN address, parses the supported proof version, obtains the same OpenPGP public certificate, recomputes the primary fingerprint and canonical message, verifies the Core signature, derives the Core ID from the Core public key, and compares it with `X-Coreid`.
5. To authenticate the **individual email**, the client separately verifies its OpenPGP message signature with that public key. A Core ID binding alone does not prove mailbox ownership or that a particular message was signed by the key owner.

This process describes the protocol; **current clients do not perform it automatically**. Until interoperable proof encoding and test vectors are available, recipients should treat `X-Coreid` as an unverified claim even when the gateway accepts it.

## Delivery limits

The service rejects malformed Core ID addresses before delivery. It carries a valid `X-Coreid` and `X-Coreid-Proof` unchanged, along with the encrypted MIME body. Depending on the delivery path, outer sender, recipient, reply, and authentication headers may be rewritten. The proof may be missing, malformed, forged, or for a different key; the service does not check it.

For outgoing header setup, see [Email headers](/docs/guide/custom-headers). For rejection codes, see [Error codes](/docs/guide/error-codes).
