---
sidebar_position: 3
---

# Email headers

The gateway checks email headers for a Core ID. If no Core ID is present, the message continues through the remaining checks.

## How to add a Core ID to email headers

The Core ID header looks like this:

```txt
X-Coreid: cb00…
```

You can add the header in several ways:

1. Programmatically
2. With a supported email client
3. With bulk-email software
4. With a plugin

### Programmatically

You can develop your own solution to add the Core ID to the email headers.

JavaScript example:

```javascript
const newHeaders = new Headers(oldHeaders);
newHeaders.set("X-Coreid", "cb00…");
```

PHPMailer example:

```php
$mail->addCustomHeader("X-Coreid", "cb00…");
```

### Using an email client

Some email clients let you add custom headers directly.

The [Evolution](https://help.gnome.org/users/evolution/) email client allows you to add [custom headers](https://help.gnome.org/users/evolution/stable/mail-composer-custom-header-lines.html.en).

The [Thunderbird](https://www.thunderbird.net/) email client allows you to add [custom headers](https://www.lifewire.com/arbitrary-custom-heading-email-thunderbird-1173089).

The [MailMate](https://freron.com/) email client lets you [configure a Core ID header](/docs/guide/mailmate-client).

### Bulk-email software

You can modify bulk-email software such as [Mailtrain](https://github.com/Mailtrain-org/mailtrain) to add the Core ID header, or develop a plugin for your preferred software.

### Plugins

This [discussion about Outlook plugins](https://www.add-in-express.com/forum/read.php?FID=5&TID=1480) provides additional guidance.

Thunderbird has a plugin called [Header Tools Lite](https://addons.thunderbird.net/en-US/thunderbird/addon/header-tools-lite/) that can add custom headers. A programmatic approach is also described on [Stack Overflow](https://stackoverflow.com/questions/162057/how-do-you-insert-email-headers-with-a-thunderbird-extension).
