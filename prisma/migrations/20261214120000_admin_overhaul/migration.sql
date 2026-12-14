-- Admin panel overhaul: manager role, lead sources, student profile, several groups per student,
-- structured group schedules, teacher photos, AI drafts and bank filters for tests.

-- CreateEnum
CREATE TYPE "AppSource" AS ENUM ('WEBSITE', 'PHONE', 'INSTAGRAM', 'TELEGRAM', 'WALK_IN', 'OTHER');

-- AlterEnum
ALTER TYPE "StaffRole" ADD VALUE 'MANAGER';

-- DropForeignKey
ALTER TABLE "Student" DROP CONSTRAINT "Student_groupId_fkey";

-- AlterTable
ALTER TABLE "Admin" ADD COLUMN     "prevLoginAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Application" ADD COLUMN     "source" "AppSource" NOT NULL DEFAULT 'WEBSITE';

-- AlterTable
ALTER TABLE "Group" ADD COLUMN     "days" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
ADD COLUMN     "endTime" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "time" TEXT NOT NULL DEFAULT '';

-- AlterTable
ALTER TABLE "Question" ADD COLUMN     "draft" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "origin" TEXT NOT NULL DEFAULT '';

-- CreateTable
CREATE TABLE "StudentGroup" (
    "studentId" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StudentGroup_pkey" PRIMARY KEY ("studentId","groupId")
);

-- CreateIndex
CREATE INDEX "StudentGroup_groupId_idx" ON "StudentGroup"("groupId");

-- AddForeignKey
ALTER TABLE "StudentGroup" ADD CONSTRAINT "StudentGroup_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentGroup" ADD CONSTRAINT "StudentGroup_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Keep every existing membership
INSERT INTO "StudentGroup" ("studentId", "groupId") SELECT "id", "groupId" FROM "Student" WHERE "groupId" IS NOT NULL;

-- AlterTable
ALTER TABLE "Student" DROP COLUMN "groupId",
ADD COLUMN     "grade" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "notes" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "parentPhone" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "placementScore" INTEGER,
ADD COLUMN     "school" TEXT NOT NULL DEFAULT '';

-- AlterTable
ALTER TABLE "Teacher" ADD COLUMN     "photoId" TEXT,
ADD COLUMN     "students" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Test" ADD COLUMN     "bankDifficulties" "Difficulty"[] DEFAULT ARRAY[]::"Difficulty"[],
ADD COLUMN     "bankTopics" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- Every question has a topic from now on
UPDATE "Question" SET "topic" = 'General' WHERE "topic" = '';
