---
sidebar_position: 1
---

# Create an alias

## Plus addressing

Every Onion Email alias supports subaddressing when the domain setting is enabled. Add `+something` before `@onion.email`:

```text
username+shopping@onion.email
username+newsletters@onion.email
username+project-name@onion.email
```

All of these addresses use the same private destination configured for `username@onion.email`. The detail after `+` is preserved with the message, so it can help you identify where an address was used or create filters in your destination mailbox.

You do not need to register each variation separately. If a dedicated routing rule for an exact plus address exists, that rule takes precedence over the base address.

:::note
Plus addressing changes the recipient alias only. The normal encryption policy still applies: messages must use OpenPGP/GPG unless the sender is explicitly allowlisted.
:::

Some email providers limit the number of aliases you can create or do not support external address names. For example, iCloud Mail does not allow you to configure an external address as an alias.

## Create an alias with Gmail

> **Note:** You need a [Google Workspace](https://workspace.google.com/) business account to configure an alias within Google Workspace without using an external server.

1. Log in to your Gmail account.
1. Click the gear icon in the upper-right corner and select "See all settings" from the drop-down menu.
1. Go to the "Accounts and Import" tab.
1. In the "Send mail as" section, click "Add another email address."
1. A new window will appear. Enter the desired name and the new alias email address. Be sure to leave the "Treat as an alias" checkbox checked.
1. Click "Next Step."
1. You will be prompted to verify the new alias. Click "Send Verification."
1. Gmail will send a verification email to the alias address. Open the email and click the verification link or enter the provided confirmation code in the "Confirm verification and add your email address" window.
1. After the alias is verified, you can send email from the new alias. Click "Compose" in Gmail and select the alias from the "From" drop-down menu.

![Gmail Alias](./img/alias-gmail.png)

## Create an alias with Outlook

To create an alias with Outlook.com, follow these steps:

1. Log in to your Outlook.com account.
1. Click the gear icon in the upper-right corner and select "View all Outlook settings" from the drop-down menu.
1. Go to the "Mail" tab and click "Sync email" in the left-hand menu.
1. Under "Set default From address," click "Add an address."
1. A new window will appear. Enter the new alias email address and click "Add."
1. Outlook.com will send a verification email to the alias address. Open the email and click the verification link or enter the provided confirmation code in the "Verify your new alias" window.
1. After the alias is verified, you can send and receive email using the new address. To send from the alias, click "New message" in Outlook.com, select the three-dot icon next to the "From" field, and choose the alias from the drop-down menu.

![Outlook Alias](./img/alias-outlook.png)

## Create an alias with a custom server

> **Note:** You need a custom email server or provider that supports sending from an alias. Some providers send a verification message to the alias. Follow the provider's verification instructions, or [contact us](mailto:contact@onion.email?key=https%3A%2F%2Fkeys.openpgp.org%2Fvks%2Fv1%2Fby-fingerprint%2FF670A2D3626AB878A46D7AA8879FF4E05B438A11) to request that its verification sender be allowlisted.

The [Roundcube webmail client](https://roundcube.net/) is a popular choice for custom email servers. To create an alias with Roundcube, follow these steps:

1. Log in to your Roundcube account.
1. Click the "Settings" gear icon in the upper-right corner.
1. In the left-hand menu, click "Filters."
1. Click the "+" icon at the bottom left of the filter list to create a filter.
1. In the "Filter Definition" section, enter a name for your new filter (e.g., "Email Forwarding").
1. Under "Filter Rules," click the "+" icon to add a rule.
    1. In the "Field" drop-down menu, select "All," or choose a specific field to forward only matching messages.
    1. In the "Operator" drop-down menu, select "contains," or choose another suitable operator.
    1. Leave the "Value" field blank if you selected "All"; otherwise, enter the value to match.
1. Under "Filter Actions," click the "+" icon to add an action.
    1. In the "Action" drop-down menu, select "Redirect message to."
    1. In the "Address" field, enter the email address you want to forward your emails to (e.g., your Onion Email address).
1. Click "Save" in the lower-right corner.

Now, all incoming emails that meet the specified filter rules will be forwarded to the email address you provided.
