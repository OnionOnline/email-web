---
sidebar_position: 3
---

# Whitelisted senders

The sender whitelist is mainly for onboarding and receiving verification codes from providers. It lets account activation messages, forwarding confirmations, sign-in codes, and security notices reach your Onion Email alias when the provider cannot send OpenPGP/GPG-encrypted mail.

## Choose a whitelist mode

In your [account](/account), create a redirection or click **Edit** beside an existing one. Choose a **Sender whitelist** mode, then save your changes:

| Mode | Behavior |
| --- | --- |
| **Default whitelist (default)** | Use the portal's built-in senders, including the examples below, plus any operator-configured defaults. |
| **Off** | Disable whitelisting for this alias. Every sender must pass the configured encryption check, and the signature check if this alias requires it. |
| **Custom** | Select one of your named sender lists for this alias. Other aliases may use the same list or a different one. Portal defaults are not included. |

New aliases default to **Default whitelist**. Existing disabled preferences stay **Off**. The mode also applies to each alias's `+` address variations. Your alias must still be active to receive messages.

You can disable the built-in list for an alias with **Off**, or replace it with your own senders by choosing **Custom** and selecting a list.

A matching sender is forwarded before the encryption or alias signature check, after Core ID address validation. Matching uses the SMTP envelope sender, not the display name or visible From header. The exception applies to all messages matching that sender; the worker does not inspect the content to distinguish verification codes from other messages. Allowing a sender does not encrypt its message. The alias must still exist and be active, and forwarding can still fail.

## Manage your custom whitelist

On the [Custom whitelist page](/account/whitelist), create or select a named list, then:

1. Choose **Email address** or **Regex pattern**.
2. Enter an address, such as `codes@example.com`, or an email pattern.
3. Click **Add whitelist entry**. Use **Remove** beside an entry to delete it.

You can create up to **10 lists per account**. Names must contain only lowercase letters, `_`, or `-`, with a maximum of **16 characters** and no spaces. Each list holds up to **100 entries**, including up to **10 regex patterns**. Email entries are limited to **254 characters**. Select a list for each alias using Custom mode. Changes to a list apply to every alias selecting it. An empty list grants no exceptions. Switching an alias to Default or Off does not delete its lists or entries. Deleting a list permanently removes all its entries; you must switch aliases using it to another list or mode first.

Custom regex patterns must contain `@`, use supported RE2 syntax, and match the entire envelope sender. Matching ignores letter case. Patterns may be entered directly or as `/pattern/` or `/pattern/i`. Other flags, lookaround, and backreferences are not supported. Entries are limited to 512 characters; plain email addresses are limited to 254. See the [accepted regex rules](./whitelist-regex.md), or open [regex101 in Golang mode](https://regex101.com/?flavor=golang) to develop a pattern.

## Examples of built-in senders

- `account-security-noreply@accountprotection.microsoft.com`
- `appleid@id.apple.com`
- `forwarding-noreply@google.com`
- `git@git.energy`
- `gitlab@mg.gitlab.com`
- `gmail-noreply@google.com`
- `info@x.com`
- `no-reply@accounts.google.com`
- `no-reply@cc.aol.com`
- `no-reply@cc.yahoo-inc.com`
- `noreply\+[a-f0-9]+@am\.atlassian\.com` (pattern)
- `noreply@blockindex.net`
- `noreply@catchthatrabbit.com`
- `noreply@coretalk.space`
- `noreply@facebookmail.com`
- `noreply@github.com`
- `noreply@keys.openpgp.org`
- `noreply@ping.exchange`
- `security-noreply@linkedin.com`
- `support@ping.exchange`
- `verify-noreply@corepass.net`
- `verify@keys.pgp.com`
- `website@huggingface.co`

The pattern entry is a regular expression: `\+` matches a literal plus sign, `[a-f0-9]+` matches one or more lowercase hexadecimal characters, and `\.` matches a literal dot. Unlike custom regex entries, this built-in pattern is **not anchored** in the worker. It can match a longer envelope sender containing that text, and its matching is case-sensitive. Built-in and operator-added plain addresses also use exact, case-sensitive comparison; custom email entries ignore letter case.

Operators may configure additional sender addresses. A service-wide whitelist switch can disable these exceptions for every alias, regardless of its selected mode.
