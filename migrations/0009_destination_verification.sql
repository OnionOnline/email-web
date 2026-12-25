CREATE TABLE "destination_verification_request" (
	"id" TEXT PRIMARY KEY NOT NULL,
	"userId" TEXT NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
	"email" TEXT NOT NULL,
	"requestedAt" INTEGER NOT NULL
);

CREATE INDEX "destination_verification_request_user_time_idx" ON "destination_verification_request" ("userId", "requestedAt");
CREATE INDEX "destination_verification_request_time_idx" ON "destination_verification_request" ("requestedAt");
