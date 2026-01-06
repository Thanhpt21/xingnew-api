-- CreateEnum
CREATE TYPE "PcbOrderStatus" AS ENUM ('NEW', 'QUOTATION_SENT', 'CONFIRMED', 'IN_PRODUCTION', 'QUALITY_CHECK', 'READY_FOR_SHIP', 'SHIPPED', 'DELIVERED', 'COMPLETED', 'CANCELLED', 'ON_HOLD');

-- CreateEnum
CREATE TYPE "PcbPaymentStatus" AS ENUM ('PENDING', 'DEPOSIT_PAID', 'FULLY_PAID', 'REFUNDED', 'PAYMENT_FAILED');

-- CreateTable
CREATE TABLE "PcbOrder" (
    "id" SERIAL NOT NULL,
    "pcbOrderId" TEXT NOT NULL,
    "pcbOrderType" TEXT NOT NULL,
    "orderDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "customerName" TEXT,
    "customerEmail" TEXT,
    "customerPhone" TEXT,
    "customerCompany" TEXT,
    "customerAddress" TEXT,
    "quantity" INTEGER NOT NULL,
    "unitPrice" INTEGER NOT NULL,
    "totalPrice" INTEGER NOT NULL,
    "fastDelivery" BOOLEAN NOT NULL DEFAULT false,
    "fastDeliveryFee" INTEGER NOT NULL,
    "finalTotal" INTEGER NOT NULL,
    "boardWidth" DOUBLE PRECISION NOT NULL,
    "boardHeight" DOUBLE PRECISION NOT NULL,
    "totalArea" DOUBLE PRECISION NOT NULL,
    "gerberFileName" TEXT,
    "gerberFileSize" INTEGER,
    "gerberFileType" TEXT,
    "gerberFileUrl" TEXT,
    "pcbDetails" JSONB,
    "assemblyDetails" JSONB,
    "stencilDetails" JSONB,
    "notes" TEXT,
    "status" "PcbOrderStatus" NOT NULL DEFAULT 'NEW',
    "paymentStatus" "PcbPaymentStatus" NOT NULL DEFAULT 'PENDING',
    "estimatedCompleteDate" TIMESTAMP(3),
    "actualCompleteDate" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PcbOrder_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PcbOrder_pcbOrderId_key" ON "PcbOrder"("pcbOrderId");

-- CreateIndex
CREATE INDEX "PcbOrder_pcbOrderId_idx" ON "PcbOrder"("pcbOrderId");

-- CreateIndex
CREATE INDEX "PcbOrder_pcbOrderType_idx" ON "PcbOrder"("pcbOrderType");

-- CreateIndex
CREATE INDEX "PcbOrder_status_idx" ON "PcbOrder"("status");

-- CreateIndex
CREATE INDEX "PcbOrder_createdAt_idx" ON "PcbOrder"("createdAt");

-- CreateIndex
CREATE INDEX "PcbOrder_customerEmail_idx" ON "PcbOrder"("customerEmail");

-- CreateIndex
CREATE INDEX "PcbOrder_customerPhone_idx" ON "PcbOrder"("customerPhone");
