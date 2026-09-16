CREATE TABLE "email_redirection" (
	"id" TEXT PRIMARY KEY NOT NULL,
	"userId" TEXT NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
	"sourceAddress" TEXT NOT NULL UNIQUE,
	"destinationAddress" TEXT NOT NULL,
	"preservePlus" INTEGER NOT NULL DEFAULT 0,
	"expiresAt" INTEGER NOT NULL DEFAULT 0,
	"createdAt" INTEGER NOT NULL,
	"updatedAt" INTEGER NOT NULL
);
CREATE INDEX "email_redirection_userId_idx" ON "email_redirection" ("userId");
CREATE INDEX "email_redirection_active_lookup_idx" ON "email_redirection" ("sourceAddress", "expiresAt");

CREATE TABLE "redirection_payment" (
	"id" TEXT PRIMARY KEY NOT NULL,
	"userId" TEXT NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
	"days" INTEGER NOT NULL,
	"amountCents" INTEGER NOT NULL,
	"status" TEXT NOT NULL DEFAULT 'pending',
	"coreportTransactionId" TEXT UNIQUE,
	"createdAt" INTEGER NOT NULL,
	"completedAt" INTEGER
);
CREATE INDEX "redirection_payment_userId_idx" ON "redirection_payment" ("userId");

CREATE TABLE "redirection_payment_item" (
	"paymentId" TEXT NOT NULL REFERENCES "redirection_payment"("id") ON DELETE CASCADE,
	"redirectionId" TEXT NOT NULL REFERENCES "email_redirection"("id") ON DELETE CASCADE,
	"appliedAt" INTEGER,
	PRIMARY KEY ("paymentId", "redirectionId")
);
