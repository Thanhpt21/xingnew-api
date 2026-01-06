/*
  Warnings:

  - You are about to drop the column `customerAddress` on the `PcbOrder` table. All the data in the column will be lost.
  - You are about to drop the column `customerCompany` on the `PcbOrder` table. All the data in the column will be lost.
  - You are about to drop the column `customerEmail` on the `PcbOrder` table. All the data in the column will be lost.
  - You are about to drop the column `customerName` on the `PcbOrder` table. All the data in the column will be lost.
  - You are about to drop the column `customerPhone` on the `PcbOrder` table. All the data in the column will be lost.

*/
-- DropIndex
DROP INDEX "PcbOrder_customerEmail_idx";

-- DropIndex
DROP INDEX "PcbOrder_customerPhone_idx";

-- AlterTable
ALTER TABLE "PcbOrder" DROP COLUMN "customerAddress",
DROP COLUMN "customerCompany",
DROP COLUMN "customerEmail",
DROP COLUMN "customerName",
DROP COLUMN "customerPhone",
ADD COLUMN     "userId" INTEGER;

-- CreateIndex
CREATE INDEX "PcbOrder_userId_idx" ON "PcbOrder"("userId");

-- AddForeignKey
ALTER TABLE "PcbOrder" ADD CONSTRAINT "PcbOrder_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
