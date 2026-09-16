INSERT OR IGNORE INTO "user" ("id", "name", "email", "emailVerified", "createdAt", "updatedAt")
VALUES ('legacy-import', 'Legacy KV import', 'legacy-import@onion.email', 1, unixepoch(), unixepoch());
