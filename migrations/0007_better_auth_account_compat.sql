-- Better Auth 1.7.5 identifies accounts by providerId/accountId and no longer
-- writes issuer. Preserve historical issuer values without requiring new ones.
CREATE TABLE "account_updated" (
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
INSERT INTO "account_updated" SELECT * FROM "account";
DROP TABLE "account";
ALTER TABLE "account_updated" RENAME TO "account";
CREATE UNIQUE INDEX "account_providerId_accountId_idx" ON "account" ("providerId", "accountId");
CREATE INDEX "account_userId_idx" ON "account" ("userId");
