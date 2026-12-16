CREATE TABLE "sender_whitelist" (
	"id" TEXT PRIMARY KEY NOT NULL,
	"userId" TEXT NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
	"name" TEXT NOT NULL CHECK (length(trim("name")) BETWEEN 1 AND 60),
	"createdAt" INTEGER NOT NULL,
	UNIQUE ("userId", "name"),
	UNIQUE ("id", "userId")
);

CREATE TRIGGER "sender_whitelist_limit" BEFORE INSERT ON "sender_whitelist"
WHEN (SELECT COUNT(*) FROM "sender_whitelist" WHERE "userId" = NEW."userId") >= 10
BEGIN SELECT RAISE(ABORT, 'WHITELIST_LIST_LIMIT'); END;

CREATE TABLE "sender_whitelist_entry" (
	"id" TEXT PRIMARY KEY NOT NULL,
	"listId" TEXT NOT NULL,
	"userId" TEXT NOT NULL,
	"kind" TEXT NOT NULL CHECK ("kind" IN ('email', 'regex')),
	"value" TEXT NOT NULL CHECK (length("value") BETWEEN 1 AND 512),
	"createdAt" INTEGER NOT NULL,
	FOREIGN KEY ("listId", "userId") REFERENCES "sender_whitelist"("id", "userId") ON DELETE CASCADE,
	UNIQUE ("listId", "kind", "value")
);

CREATE INDEX "sender_whitelist_entry_list_idx" ON "sender_whitelist_entry" ("listId", "userId");
CREATE TRIGGER "sender_whitelist_entry_limit" BEFORE INSERT ON "sender_whitelist_entry"
WHEN (SELECT COUNT(*) FROM "sender_whitelist_entry" WHERE "listId" = NEW."listId") >= 100
BEGIN SELECT RAISE(ABORT, 'WHITELIST_LIMIT'); END;
CREATE TRIGGER "sender_whitelist_regex_limit" BEFORE INSERT ON "sender_whitelist_entry"
WHEN NEW."kind" = 'regex' AND (SELECT COUNT(*) FROM "sender_whitelist_entry" WHERE "listId" = NEW."listId" AND "kind" = 'regex') >= 10
BEGIN SELECT RAISE(ABORT, 'WHITELIST_REGEX_LIMIT'); END;

ALTER TABLE "email_redirection" ADD COLUMN "whitelistId" TEXT REFERENCES "sender_whitelist"("id") ON DELETE RESTRICT;

INSERT INTO "sender_whitelist" ("id", "userId", "name", "createdAt")
SELECT 'legacy:' || "id", "id", 'My whitelist', unixepoch() FROM "user"
WHERE "id" IN (SELECT "userId" FROM "user_whitelist" UNION SELECT "userId" FROM "email_redirection" WHERE "whitelistMode" = 'custom');

INSERT INTO "sender_whitelist" ("id", "userId", "name", "createdAt")
SELECT DISTINCT 'legacy:' || "userId" || ':' || "groupIndex", "userId", 'Imported patterns ' || ("groupIndex" + 1), unixepoch()
FROM (SELECT "userId", (row_number() OVER (PARTITION BY "userId" ORDER BY "createdAt", "id") - 1) / 10 AS "groupIndex"
	FROM "user_whitelist" WHERE "kind" = 'regex') WHERE "groupIndex" > 0;

INSERT INTO "sender_whitelist_entry" ("id", "listId", "userId", "kind", "value", "createdAt")
SELECT w."id", CASE WHEN r."groupIndex" > 0 THEN 'legacy:' || w."userId" || ':' || r."groupIndex" ELSE 'legacy:' || w."userId" END,
	w."userId", w."kind", w."value", w."createdAt"
FROM "user_whitelist" AS w
LEFT JOIN (SELECT "id", (row_number() OVER (PARTITION BY "userId" ORDER BY "createdAt", "id") - 1) / 10 AS "groupIndex"
	FROM "user_whitelist" WHERE "kind" = 'regex') AS r ON r."id" = w."id";

UPDATE "email_redirection" SET "whitelistId" = 'legacy:' || "userId" WHERE "whitelistMode" = 'custom';
