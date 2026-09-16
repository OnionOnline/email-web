ALTER TABLE "email_redirection" ADD COLUMN "expiryReminderSentFor" INTEGER;

CREATE INDEX "email_redirection_expiry_reminder_idx"
	ON "email_redirection" ("expiresAt", "expiryReminderSentFor");
