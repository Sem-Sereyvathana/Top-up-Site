-- CreateTable
CREATE TABLE "TelegramLoginToken" (
    "token" TEXT NOT NULL,
    "telegramId" TEXT,
    "telegramUsername" TEXT,
    "consumed" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TelegramLoginToken_pkey" PRIMARY KEY ("token")
);

-- CreateIndex
CREATE INDEX "TelegramLoginToken_expiresAt_idx" ON "TelegramLoginToken"("expiresAt");

