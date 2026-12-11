-- DropIndex
DROP INDEX "Payment_paymeTransId_key";

-- AlterTable
ALTER TABLE "Payment" DROP COLUMN "paymeCancelTime",
DROP COLUMN "paymeCreateTime",
DROP COLUMN "paymePerformTime",
DROP COLUMN "paymeReason",
DROP COLUMN "paymeState",
DROP COLUMN "paymeTime",
DROP COLUMN "paymeTransId";

-- CreateTable
CREATE TABLE "PaymeTx" (
    "id" TEXT NOT NULL,
    "paymentId" TEXT NOT NULL,
    "state" INTEGER NOT NULL,
    "amount" BIGINT NOT NULL,
    "time" BIGINT NOT NULL,
    "createTime" BIGINT NOT NULL,
    "performTime" BIGINT NOT NULL DEFAULT 0,
    "cancelTime" BIGINT NOT NULL DEFAULT 0,
    "reason" INTEGER,

    CONSTRAINT "PaymeTx_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PaymeTx_paymentId_idx" ON "PaymeTx"("paymentId");

-- CreateIndex
CREATE INDEX "PaymeTx_time_idx" ON "PaymeTx"("time");

-- AddForeignKey
ALTER TABLE "PaymeTx" ADD CONSTRAINT "PaymeTx_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "Payment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

