CREATE TABLE "user" (
	"id" TEXT PRIMARY KEY NOT NULL,
	"name" TEXT NOT NULL,
	"email" TEXT NOT NULL UNIQUE,
	"emailVerified" INTEGER NOT NULL DEFAULT 0,
	"image" TEXT,
	"createdAt" INTEGER NOT NULL,
	"updatedAt" INTEGER NOT NULL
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
CREATE INDEX "session_userId_idx" ON "session" ("userId");

CREATE TABLE "account" (
	"id" TEXT PRIMARY KEY NOT NULL,
	"userId" TEXT NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
	"issuer" TEXT NOT NULL,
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
CREATE UNIQUE INDEX "account_issuer_accountId_idx" ON "account" ("issuer", "accountId");
CREATE INDEX "account_userId_idx" ON "account" ("userId");

CREATE TABLE "verification" (
	"id" TEXT PRIMARY KEY NOT NULL,
	"identifier" TEXT NOT NULL,
	"value" TEXT NOT NULL,
	"expiresAt" INTEGER NOT NULL,
	"createdAt" INTEGER NOT NULL,
	"updatedAt" INTEGER NOT NULL
);
CREATE INDEX "verification_identifier_idx" ON "verification" ("identifier");
