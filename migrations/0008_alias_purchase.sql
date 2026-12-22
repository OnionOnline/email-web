CREATE TABLE "alias_purchase" (
	"id" TEXT PRIMARY KEY NOT NULL,
	"userId" TEXT NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
	"sourceAddress" TEXT NOT NULL,
	"destinationAddress" TEXT NOT NULL,
	"preservePlus" INTEGER NOT NULL CHECK ("preservePlus" IN (0, 1)),
	"whitelistMode" TEXT NOT NULL CHECK ("whitelistMode" IN ('default', 'off', 'custom')),
	"whitelistId" TEXT,
	"requireSignature" INTEGER NOT NULL CHECK ("requireSignature" IN (0, 1)),
	"provider" TEXT NOT NULL CHECK ("provider" IN ('coreport', 'corepay_once', 'corepay_recurring')),
	"periods" INTEGER NOT NULL CHECK ("periods" BETWEEN 1 AND 24),
	"amountCents" INTEGER NOT NULL CHECK ("amountCents" > 0),
	"paymentId" TEXT UNIQUE,
	"checkoutUrl" TEXT NOT NULL,
	"transactionId" TEXT UNIQUE,
	"status" TEXT NOT NULL DEFAULT 'pending' CHECK ("status" IN ('pending', 'fulfilled', 'address_taken')),
	"redirectionId" TEXT,
	"createdAt" INTEGER NOT NULL,
	"paidAt" INTEGER,
	"fulfilledAt" INTEGER
);

CREATE INDEX "alias_purchase_user_status_idx" ON "alias_purchase" ("userId", "status", "createdAt");

CREATE TABLE "alias_purchase_receipt" (
	"transactionId" TEXT PRIMARY KEY NOT NULL,
	"purchaseId" TEXT NOT NULL REFERENCES "alias_purchase"("id") ON DELETE CASCADE,
	"receivedAt" INTEGER NOT NULL
);
