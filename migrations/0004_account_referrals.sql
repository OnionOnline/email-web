CREATE TABLE "account_referral" (
	"userId" TEXT PRIMARY KEY NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
	"referrals" TEXT NOT NULL CHECK (json_valid("referrals") AND json_type("referrals") = 'array' AND json_array_length("referrals") BETWEEN 1 AND 5),
	"createdAt" INTEGER NOT NULL
);
