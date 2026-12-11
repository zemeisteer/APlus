
-- AlterTable
ALTER TABLE "Settings" ALTER COLUMN "accentColor" SET DEFAULT '#F5B800';

UPDATE "Settings" SET "accentColor" = '#F5B800' WHERE "accentColor" = '#F2B705';
