ALTER TABLE "email_redirection"
	ADD COLUMN "sponsored" INTEGER NOT NULL DEFAULT 0 CHECK ("sponsored" IN (0, 1));

ALTER TABLE "email_redirection"
	ADD COLUMN "sponsored_level" INTEGER CHECK ("sponsored_level" IS NULL OR "sponsored_level" BETWEEN 1 AND 3);

CREATE INDEX "email_redirection_sponsored_idx"
	ON "email_redirection" ("sponsored", "sponsored_level");
