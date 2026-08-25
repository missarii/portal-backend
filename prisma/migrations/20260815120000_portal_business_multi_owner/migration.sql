-- Allow one buyer User to own multiple Portal Business listings.
-- Drops the 1:1 unique on ownerUserId and adds a non-unique index.

DROP INDEX IF EXISTS "businesses_ownerUserId_key";

CREATE INDEX IF NOT EXISTS "businesses_ownerUserId_idx" ON "businesses"("ownerUserId");
