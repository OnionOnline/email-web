---
sidebar_position: 5
---

# MailMate client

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

MailMate will now include the configured header in outgoing messages.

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
