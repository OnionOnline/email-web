CREATE TABLE "registration_result" (
	"credentialId" TEXT PRIMARY KEY NOT NULL,
	"code" TEXT NOT NULL CHECK ("code" IN ('CORE_ID_TAKEN')),
	"createdAt" INTEGER NOT NULL
);
CREATE INDEX "registration_result_created_idx" ON "registration_result" ("createdAt");
