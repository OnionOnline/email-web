ALTER TABLE "email_redirection" ADD COLUMN "pendingPayment" INTEGER NOT NULL DEFAULT 0 CHECK ("pendingPayment" IN (0, 1));
CREATE UNIQUE INDEX "email_redirection_one_pending_payment_idx" ON "email_redirection" ("userId") WHERE "pendingPayment" = 1;
ALTER TABLE "corepay_one_time_order" ADD COLUMN "amountCents" INTEGER CHECK ("amountCents" IS NULL OR "amountCents" > 0);
