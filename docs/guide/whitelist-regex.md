---
title: Regex rules for custom sender whitelist
sidebar_position: 3.5
---

# Regex rules for sender exceptions

Custom sender patterns match the **SMTP envelope sender** of incoming email. A match lets that sender bypass the alias's normal encryption and signature checks, so keep each pattern as narrow as you can. The rule applies only to aliases set to **Custom** whitelist mode.

## Accepted pattern format

- Enter a pattern of up to **512 characters** that contains `@`.
- The portal uses **RE2 syntax** through RE2JS. Lookaround and backreferences are unavailable.
- Matching is **case-insensitive** and must cover the **entire sender address**. You do not need to type `^` and `$` in the portal.
- A plain pattern is preferred. `/pattern/` and `/pattern/i` are also accepted; other flags are rejected.
- Invalid or unsupported syntax is rejected when you save. You do not need to provide an example address.
- Each list allows at most **10 regex patterns**. Patterns whose compiled RE2JS program exceeds **128 instructions** are rejected to limit work during mail processing. The form shows validation errors before you add an entry.

For example, `noreply\+[a-f0-9]+@am\.atlassian\.com` matches an address such as `noreply+abc123@am.atlassian.com`. The `\+` and `\.` match literal punctuation. A broad pattern such as `.*@example\.com` would allow every envelope sender at that domain.

## Test a pattern

Use [regex101 with the Golang flavor selected](https://regex101.com/?flavor=golang) to develop a pattern. Go's regex syntax is close to RE2, but the portal's RE2JS validator determines what is accepted. regex101 can highlight a substring match; to check the portal's whole-address behavior there, test your pattern inside `^(?:` and `)$` and try addresses that should match and should not match.

See the [RE2 syntax reference](https://github.com/google/re2/wiki/Syntax) for operators and escapes. Return to [whitelisted senders](./whitelisted-senders.md) for the other whitelist modes and built-in sender list.
