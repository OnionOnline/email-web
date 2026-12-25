CREATE TABLE "email_subaddress" (
	"id" TEXT PRIMARY KEY NOT NULL,
	"redirectionId" TEXT NOT NULL REFERENCES "email_redirection"("id") ON DELETE CASCADE,
	"tag" TEXT NOT NULL,
	"destinationAddress" TEXT NOT NULL,
	"createdAt" INTEGER NOT NULL,
	"updatedAt" INTEGER NOT NULL,
	UNIQUE ("redirectionId", "tag")
);

CREATE INDEX "email_subaddress_redirection_idx" ON "email_subaddress" ("redirectionId");
