CREATE TABLE "account_notification" (
	"userId" TEXT PRIMARY KEY NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
	"email" TEXT CHECK ("email" IS NULL OR length("email") BETWEEN 3 AND 254),
	"dismissed" INTEGER NOT NULL DEFAULT 0 CHECK ("dismissed" IN (0, 1)),
	"updatedAt" INTEGER NOT NULL
);

CREATE TRIGGER "sender_whitelist_name_insert" BEFORE INSERT ON "sender_whitelist"
WHEN length(NEW."name") NOT BETWEEN 1 AND 16 OR NEW."name" GLOB '*[^a-z_-]*'
BEGIN SELECT RAISE(ABORT, 'WHITELIST_NAME_INVALID'); END;

CREATE TRIGGER "sender_whitelist_name_update" BEFORE UPDATE OF "name" ON "sender_whitelist"
WHEN length(NEW."name") NOT BETWEEN 1 AND 16 OR NEW."name" GLOB '*[^a-z_-]*'
BEGIN SELECT RAISE(ABORT, 'WHITELIST_NAME_INVALID'); END;

CREATE TRIGGER "sender_whitelist_email_insert" BEFORE INSERT ON "sender_whitelist_entry"
WHEN NEW."kind" = 'email' AND length(NEW."value") > 254
BEGIN SELECT RAISE(ABORT, 'WHITELIST_EMAIL_TOO_LONG'); END;

ALTER TABLE "alias_subscription" ADD COLUMN "graceNoticeSentFor" INTEGER;
ALTER TABLE "email_redirection" ADD COLUMN "deletionReminderSentFor" INTEGER;
ALTER TABLE "email_redirection" ADD COLUMN "cleanupNotBefore" INTEGER;
UPDATE "email_redirection" SET "cleanupNotBefore" = unixepoch() + 5 * 86400 WHERE "sponsored" = 0;
