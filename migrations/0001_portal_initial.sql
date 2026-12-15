-- Initial schema for a new Onion Email portal database.
-- Apply only to an empty database. Existing installations need incremental migrations.

-- Tables
CREATE TABLE "user" (
	"id" TEXT PRIMARY KEY NOT NULL,
	"name" TEXT NOT NULL,
	"email" TEXT NOT NULL UNIQUE,
	"emailVerified" INTEGER NOT NULL DEFAULT 0,
	"image" TEXT,
	"createdAt" INTEGER NOT NULL,
	"updatedAt" INTEGER NOT NULL,
	"isAnonymous" INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE "session" (
	"id" TEXT PRIMARY KEY NOT NULL,
	"userId" TEXT NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
	"token" TEXT NOT NULL UNIQUE,
	"expiresAt" INTEGER NOT NULL,
	"ipAddress" TEXT,
	"userAgent" TEXT,
	"createdAt" INTEGER NOT NULL,
	"updatedAt" INTEGER NOT NULL
);

CREATE TABLE "account" (
	"id" TEXT PRIMARY KEY NOT NULL,
	"userId" TEXT NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
	"issuer" TEXT,
	"accountId" TEXT NOT NULL,
	"providerId" TEXT NOT NULL,
	"accessToken" TEXT,
	"refreshToken" TEXT,
	"accessTokenExpiresAt" INTEGER,
	"refreshTokenExpiresAt" INTEGER,
	"scope" TEXT,
	"idToken" TEXT,
	"password" TEXT,
	"createdAt" INTEGER NOT NULL,
	"updatedAt" INTEGER NOT NULL
);

CREATE TABLE "verification" (
	"id" TEXT PRIMARY KEY NOT NULL,
	"identifier" TEXT NOT NULL,
	"value" TEXT NOT NULL,
	"expiresAt" INTEGER NOT NULL,
	"createdAt" INTEGER NOT NULL,
	"updatedAt" INTEGER NOT NULL
);

CREATE TABLE "passkey" (
	"id" TEXT PRIMARY KEY NOT NULL,
	"name" TEXT,
	"publicKey" TEXT NOT NULL,
	"userId" TEXT NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
	"credentialID" TEXT NOT NULL UNIQUE,
	"counter" INTEGER NOT NULL,
	"deviceType" TEXT NOT NULL,
	"backedUp" INTEGER NOT NULL,
	"transports" TEXT,
	"createdAt" INTEGER,
	"aaguid" TEXT
);

CREATE TABLE "corepass_profile" (
	"id" TEXT PRIMARY KEY NOT NULL,
	"userId" TEXT NOT NULL UNIQUE REFERENCES "user"("id") ON DELETE CASCADE,
	"coreId" TEXT NOT NULL,
	"o18y" INTEGER NOT NULL,
	"o21y" INTEGER NOT NULL,
	"kyc" INTEGER NOT NULL,
	"kycDoc" TEXT,
	"backedUp" INTEGER,
	"providedTill" INTEGER
);

CREATE TABLE "restore_challenge" (
	"id" TEXT PRIMARY KEY NOT NULL,
	"userId" TEXT,
	"status" TEXT NOT NULL,
	"expiresAt" INTEGER NOT NULL
);

CREATE TABLE "connectRequest" (
	"id" TEXT PRIMARY KEY NOT NULL,
	"requestId" TEXT NOT NULL UNIQUE,
	"challenge" TEXT NOT NULL,
	"secretHash" TEXT NOT NULL,
	"status" TEXT NOT NULL,
	"account" TEXT,
	"expiresAt" INTEGER NOT NULL
);

CREATE TABLE "connectWallet" (
	"id" TEXT PRIMARY KEY NOT NULL,
	"identity" TEXT NOT NULL UNIQUE,
	"userId" TEXT NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
	"createdAt" INTEGER NOT NULL
);

CREATE TABLE "email_redirection" (
	"id" TEXT PRIMARY KEY NOT NULL,
	"userId" TEXT NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
	"sourceAddress" TEXT NOT NULL UNIQUE,
	"destinationAddress" TEXT NOT NULL,
	"preservePlus" INTEGER NOT NULL DEFAULT 0,
	"expiresAt" INTEGER NOT NULL DEFAULT 0,
	"createdAt" INTEGER NOT NULL,
	"updatedAt" INTEGER NOT NULL,
	"expiryReminderSentFor" INTEGER,
	"sponsored" INTEGER NOT NULL DEFAULT 0 CHECK ("sponsored" IN (0, 1)),
	"sponsored_level" INTEGER CHECK ("sponsored_level" IS NULL OR "sponsored_level" BETWEEN 1 AND 3),
	"allowWhitelist" INTEGER NOT NULL DEFAULT 1 CHECK ("allowWhitelist" IN (0, 1)),
	"whitelistMode" TEXT NOT NULL DEFAULT 'default' CHECK ("whitelistMode" IN ('default', 'off', 'custom')),
	"requireSignature" INTEGER NOT NULL DEFAULT 0 CHECK ("requireSignature" IN (0, 1))
);

CREATE TABLE "user_whitelist" (
	"id" TEXT PRIMARY KEY NOT NULL,
	"userId" TEXT NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
	"kind" TEXT NOT NULL CHECK ("kind" IN ('email', 'regex')),
	"value" TEXT NOT NULL CHECK (length("value") BETWEEN 1 AND 512),
	"sampleAddress" TEXT,
	"createdAt" INTEGER NOT NULL,
	UNIQUE ("userId", "kind", "value")
);

CREATE TABLE "alias_subscription" (
	"redirectionId" TEXT PRIMARY KEY NOT NULL REFERENCES "email_redirection"("id") ON DELETE CASCADE,
	"userId" TEXT NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
	"stripeSubscriptionId" TEXT UNIQUE,
	"stripeCustomerId" TEXT,
	"checkoutSessionId" TEXT UNIQUE,
	"status" TEXT NOT NULL DEFAULT 'checkout_pending',
	"currentPeriodEnd" INTEGER NOT NULL DEFAULT 0,
	"graceUntil" INTEGER NOT NULL DEFAULT 0,
	"cancelAtPeriodEnd" INTEGER NOT NULL DEFAULT 0,
	"createdAt" INTEGER NOT NULL,
	"updatedAt" INTEGER NOT NULL,
	"provider" TEXT NOT NULL DEFAULT 'stripe',
	"corepayIntentId" TEXT,
	"corepayPaymentId" TEXT,
	"corepayCheckoutUrl" TEXT
);

CREATE TABLE "redirection_payment" (
	"id" TEXT PRIMARY KEY NOT NULL,
	"userId" TEXT NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
	"days" INTEGER NOT NULL,
	"amountCents" INTEGER NOT NULL,
	"status" TEXT NOT NULL DEFAULT 'pending',
	"coreportTransactionId" TEXT UNIQUE,
	"createdAt" INTEGER NOT NULL,
	"completedAt" INTEGER,
	"months" INTEGER NOT NULL DEFAULT 0,
	"provider" TEXT NOT NULL CHECK ("provider" IN ('coreport', 'gatepay')),
	"gatepayPrepayId" TEXT,
	"gatepayTransactionId" TEXT
);

CREATE TABLE "redirection_payment_item" (
	"paymentId" TEXT NOT NULL REFERENCES "redirection_payment"("id") ON DELETE CASCADE,
	"redirectionId" TEXT NOT NULL REFERENCES "email_redirection"("id") ON DELETE CASCADE,
	"appliedAt" INTEGER,
	PRIMARY KEY ("paymentId", "redirectionId")
);

CREATE TABLE "corepay_receipt" (
	"transactionId" TEXT PRIMARY KEY NOT NULL,
	"redirectionId" TEXT NOT NULL REFERENCES "email_redirection"("id") ON DELETE CASCADE,
	"paymentId" TEXT NOT NULL,
	"receivedAt" INTEGER NOT NULL,
	"appliedAt" INTEGER
);

CREATE TABLE "gatepay_customer" (
	"id" INTEGER PRIMARY KEY AUTOINCREMENT,
	"userId" TEXT NOT NULL UNIQUE REFERENCES "user"("id") ON DELETE CASCADE
);

-- Indexes
CREATE UNIQUE INDEX "account_providerId_accountId_idx" ON "account" ("providerId", "accountId");

CREATE INDEX "account_userId_idx" ON "account" ("userId");

CREATE UNIQUE INDEX "alias_subscription_corepay_intent_idx" ON "alias_subscription" ("corepayIntentId");

CREATE UNIQUE INDEX "alias_subscription_corepay_payment_idx" ON "alias_subscription" ("corepayPaymentId");

CREATE INDEX "alias_subscription_grace_idx" ON "alias_subscription" ("graceUntil");

CREATE INDEX "alias_subscription_userId_idx" ON "alias_subscription" ("userId");

CREATE INDEX "connectRequest_expiresAt_idx" ON "connectRequest" ("expiresAt");

CREATE INDEX "connectWallet_userId_idx" ON "connectWallet" ("userId");

CREATE UNIQUE INDEX "corepass_profile_coreId_idx" ON "corepass_profile" ("coreId");

CREATE INDEX "email_redirection_active_lookup_idx" ON "email_redirection" ("sourceAddress", "expiresAt");

CREATE INDEX "email_redirection_expiry_reminder_idx"
	ON "email_redirection" ("expiresAt", "expiryReminderSentFor");

CREATE INDEX "email_redirection_sponsored_idx"
	ON "email_redirection" ("sponsored", "sponsored_level");

CREATE INDEX "email_redirection_userId_idx" ON "email_redirection" ("userId");

CREATE INDEX "passkey_userId_idx" ON "passkey" ("userId");

CREATE UNIQUE INDEX "redirection_payment_gatepay_prepay_idx" ON "redirection_payment" ("gatepayPrepayId");

CREATE UNIQUE INDEX "redirection_payment_gatepay_transaction_idx" ON "redirection_payment" ("gatepayTransactionId");

CREATE INDEX "redirection_payment_userId_idx" ON "redirection_payment" ("userId");

CREATE INDEX "session_userId_idx" ON "session" ("userId");

CREATE INDEX "verification_identifier_idx" ON "verification" ("identifier");

-- Triggers
CREATE TRIGGER "user_whitelist_limit"
BEFORE INSERT ON "user_whitelist"
WHEN (SELECT COUNT(*) FROM "user_whitelist" WHERE "userId" = NEW."userId") >= 100
BEGIN
	SELECT RAISE(ABORT, 'WHITELIST_LIMIT');
END;

-- Keep the legacy owner available for an explicit KV redirection import.
INSERT OR IGNORE INTO "user" ("id", "name", "email", "emailVerified", "createdAt", "updatedAt")
VALUES ('legacy-import', 'Legacy KV import', 'legacy-import@onion.email', 1, unixepoch(), unixepoch());
