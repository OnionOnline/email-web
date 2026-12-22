ALTER TABLE "email_redirection" ADD COLUMN "lifecycleNoticeDay" INTEGER;
UPDATE "email_redirection" SET "cleanupNotBefore" = MAX(COALESCE("cleanupNotBefore", 0), CASE WHEN "expiresAt" <= unixepoch() THEN unixepoch() + 14 * 86400 ELSE "expiresAt" + 14 * 86400 END) WHERE "sponsored" = 0;
ALTER TABLE "email_redirection" ADD COLUMN "lifecycleNoticeFor" INTEGER;
CREATE TABLE "corepay_one_time_order" (
	"id" TEXT PRIMARY KEY NOT NULL,
	"userId" TEXT NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
	"redirectionId" TEXT NOT NULL REFERENCES "email_redirection"("id") ON DELETE CASCADE,
	"months" INTEGER NOT NULL CHECK ("months" BETWEEN 1 AND 24),
	"paymentId" TEXT UNIQUE,
	"status" TEXT NOT NULL DEFAULT 'pending',
	"createdAt" INTEGER NOT NULL,
	"completedAt" INTEGER
);
