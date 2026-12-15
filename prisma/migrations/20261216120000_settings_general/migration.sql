-- General settings: tagline, public email and social links (all optional with defaults).
ALTER TABLE "Settings" ADD COLUMN "tagline" JSONB NOT NULL DEFAULT '{}';
ALTER TABLE "Settings" ADD COLUMN "email" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Settings" ADD COLUMN "telegram" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Settings" ADD COLUMN "instagram" TEXT NOT NULL DEFAULT '';
