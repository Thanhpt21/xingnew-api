/*
  Warnings:

  - You are about to drop the column `currency` on the `Order` table. All the data in the column will be lost.
  - You are about to drop the column `inventoryUpdated` on the `Order` table. All the data in the column will be lost.
  - You are about to drop the column `reservedUntil` on the `Order` table. All the data in the column will be lost.
  - You are about to drop the column `shippingInfo` on the `Order` table. All the data in the column will be lost.
  - You are about to drop the column `sku` on the `OrderItem` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "Order" DROP COLUMN "currency",
DROP COLUMN "inventoryUpdated",
DROP COLUMN "reservedUntil",
DROP COLUMN "shippingInfo";

-- AlterTable
ALTER TABLE "OrderItem" DROP COLUMN "sku";
