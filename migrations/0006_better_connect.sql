CREATE TABLE "connectRequest" (
	"id" TEXT PRIMARY KEY NOT NULL,
	"requestId" TEXT NOT NULL UNIQUE,
	"challenge" TEXT NOT NULL,
	"secretHash" TEXT NOT NULL,
	"status" TEXT NOT NULL,
	"account" TEXT,
	"expiresAt" INTEGER NOT NULL
);
CREATE INDEX "connectRequest_expiresAt_idx" ON "connectRequest" ("expiresAt");

CREATE TABLE "connectWallet" (
	"id" TEXT PRIMARY KEY NOT NULL,
	"identity" TEXT NOT NULL UNIQUE,
	"userId" TEXT NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
	"createdAt" INTEGER NOT NULL
);
CREATE INDEX "connectWallet_userId_idx" ON "connectWallet" ("userId");
