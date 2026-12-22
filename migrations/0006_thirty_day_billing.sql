-- NULL keeps the calendar-month terms of orders and subscriptions created before this change.
ALTER TABLE "alias_subscription" ADD COLUMN "periodDays" INTEGER CHECK ("periodDays" IS NULL OR "periodDays" = 30);
ALTER TABLE "redirection_payment" ADD COLUMN "periodDays" INTEGER CHECK ("periodDays" IS NULL OR "periodDays" = 30);
ALTER TABLE "corepay_one_time_order" ADD COLUMN "periodDays" INTEGER CHECK ("periodDays" IS NULL OR "periodDays" = 30);
