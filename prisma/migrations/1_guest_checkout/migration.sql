-- AlterTable
ALTER TABLE "Game" ADD COLUMN     "allowGuestCheckout" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "guestEmail" TEXT,
ADD COLUMN     "guestExpiresAt" TIMESTAMP(3),
ADD COLUMN     "guestPhone" TEXT,
ADD COLUMN     "guestToken" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Order_guestToken_key" ON "Order"("guestToken");

