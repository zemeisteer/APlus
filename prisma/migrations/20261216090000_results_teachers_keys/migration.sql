-- AlterTable
ALTER TABLE "ShowcaseResult" ADD COLUMN     "certId" TEXT,
ADD COLUMN     "note" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "Teacher" ADD COLUMN     "subjects" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "position" TEXT NOT NULL DEFAULT 'teacher',
ADD COLUMN     "rwScore" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "mathScore" INTEGER NOT NULL DEFAULT 0;

-- Existing teachers keep their one subject
UPDATE "Teacher" SET "subjects" = ARRAY["role"] WHERE cardinality("subjects") = 0;

-- CreateTable
CREATE TABLE "IntegrationKey" (
    "name" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "last4" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "updatedBy" TEXT NOT NULL,

    CONSTRAINT "IntegrationKey_pkey" PRIMARY KEY ("name")
);
