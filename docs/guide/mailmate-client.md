---
sidebar_position: 5
---

# MailMate client

## Core ID headers

The gateway checks the `X-Coreid` address format and checksum. It forwards a valid header and any `X-Coreid-Proof` unchanged; a recipient client must verify the proof. See [Core ID Email Verification](/docs/guide/coreid-email-verification) before configuring headers.

## Add a Core ID header

MailMate can add an `X-Coreid` header to outgoing messages. You can configure a default value or leave the value empty and enter it for each message.

### Configure the header

1. **Open Terminal:** Open the Terminal application.

2. **Enter the command:** Run the following command. Replace `<your_value>` with the default Core ID, or leave it blank for an empty value.

    ```bash
    defaults write com.freron.MailMate MmAdditionalComposerHeaders "( { headerName = 'X-Coreid'; defaultValue = '<your_value>'; type = 'plain'; } )"
    ```

    For example, to configure a default value, run:

    ```bash
    defaults write com.freron.MailMate MmAdditionalComposerHeaders "( { headerName = 'X-Coreid'; defaultValue = 'cb00…'; type = 'plain'; } )"
    ```

    To configure an empty value, omit the value:

    ```bash
    defaults write com.freron.MailMate MmAdditionalComposerHeaders "( { headerName = 'X-Coreid'; defaultValue = ''; type = 'plain'; } )"
    ```

3. **Restart MailMate:** Restart MailMate to apply the change.

### Additional notes

- **Editing the Core ID:** You can edit the `X-Coreid` header for each message, whether you configured a default value or left it empty.
- **Multiple headers:** To add more custom headers, include additional header configurations in the command.

When a compatible client can generate a Core ID proof, configure both `X-Coreid` and `X-Coreid-Proof` with that client's values. The proof wire format is still being finalized; do not substitute a generic signature or treat the gateway's acceptance as proof verification.

MailMate will now include the configured header in outgoing messages.

The shortened `cb00…` value above is illustrative. Replace it with your complete 44-character Core ID before using it as a default.

## Set a Core ID as the full name for an IMAP account

You can also use your Core ID as the full name in MailMate's IMAP account settings.

### Configure the full name

1. **Open the IMAP account settings:**
   - Open MailMate.
   - Navigate to the top menu and select `File`.
   - Choose `Edit IMAP Account`.
   - Select the account that you want to modify.

2. **Set the full name:**
   - Locate the `Full Name` field.
   - Enter your Core ID, such as `cb00…`.

3. **Save the changes:**
   - Save the account settings.
   - Close the settings window.

### Important notes

- **Visibility:** Recipients will see this full name as part of your sender identity.
- **Different accounts:** You can configure a different Core ID for each MailMate account.
- **Consistency:** Use the same Core ID in your account name and headers when you want a consistent sender identity.

MailMate will use the Core ID as the sender name for messages from that account.
