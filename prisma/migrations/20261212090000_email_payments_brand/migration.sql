-- CreateEnum
CREATE TYPE "PayMethod" AS ENUM ('CARD', 'CLICK', 'PAYME', 'CASH');

-- CreateEnum
CREATE TYPE "PayStatus" AS ENUM ('PENDING', 'REVIEW', 'PAID', 'REJECTED', 'CANCELLED', 'REFUNDED');

-- CreateEnum
CREATE TYPE "CodePurpose" AS ENUM ('VERIFY_EMAIL', 'RESET_PASSWORD');

-- AlterTable
ALTER TABLE "Asset" ADD COLUMN     "ownerId" TEXT,
ADD COLUMN     "private" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Settings" ADD COLUMN     "accentColor" TEXT NOT NULL DEFAULT '#F2B705',
ADD COLUMN     "inkColor" TEXT NOT NULL DEFAULT '#0F1B33',
ADD COLUMN     "logoId" TEXT,
ADD COLUMN     "payCard" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "payCardBank" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "payCardHolder" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "payNote" JSONB NOT NULL DEFAULT '{}';

-- AlterTable
ALTER TABLE "Student" ADD COLUMN     "email" TEXT,
ADD COLUMN     "emailVerifiedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "Payment" (
    "id" TEXT NOT NULL,
    "number" SERIAL NOT NULL,
    "studentId" TEXT NOT NULL,
    "courseId" TEXT,
    "months" INTEGER NOT NULL DEFAULT 1,
    "amount" INTEGER NOT NULL,
    "method" "PayMethod" NOT NULL,
    "status" "PayStatus" NOT NULL DEFAULT 'PENDING',
    "screenshotId" TEXT,
    "note" TEXT NOT NULL DEFAULT '',
    "adminNote" TEXT NOT NULL DEFAULT '',
    "reviewedById" TEXT,
    "paidAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "clickTransId" TEXT,
    "clickPaydocId" TEXT,
    "paymeTransId" TEXT,
    "paymeState" INTEGER,
    "paymeTime" BIGINT,
    "paymeCreateTime" BIGINT,
    "paymePerformTime" BIGINT,
    "paymeCancelTime" BIGINT,
    "paymeReason" INTEGER,

    CONSTRAINT "Payment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmailCode" (
    "id" TEXT NOT NULL,
    "purpose" "CodePurpose" NOT NULL,
    "email" TEXT NOT NULL,
    "userKind" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmailCode_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Payment_number_key" ON "Payment"("number");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_clickTransId_key" ON "Payment"("clickTransId");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_paymeTransId_key" ON "Payment"("paymeTransId");

-- CreateIndex
CREATE INDEX "Payment_status_createdAt_idx" ON "Payment"("status", "createdAt");

-- CreateIndex
CREATE INDEX "Payment_studentId_idx" ON "Payment"("studentId");

-- CreateIndex
CREATE INDEX "EmailCode_email_createdAt_idx" ON "EmailCode"("email", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Student_email_key" ON "Student"("email");

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_screenshotId_fkey" FOREIGN KEY ("screenshotId") REFERENCES "Asset"("id") ON DELETE SET NULL ON UPDATE CASCADE;

