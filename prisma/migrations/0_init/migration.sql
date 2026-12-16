-- CreateTable
CREATE TABLE "Game" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "publisher" TEXT,
    "description" TEXT,
    "imageUrl" TEXT NOT NULL,
    "bannerUrl" TEXT,
    "currencyName" TEXT NOT NULL,
    "uidLabel" TEXT NOT NULL DEFAULT 'Player ID',
    "uidExample" TEXT,
    "featured" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "manualPaused" BOOLEAN NOT NULL DEFAULT false,
    "manualPauseReason" TEXT,
    "manualReopenAt" TIMESTAMP(3),
    "manualReminderSent" BOOLEAN NOT NULL DEFAULT false,
    "seoTitle" TEXT,
    "seoDescription" TEXT,
    "deliveryMode" TEXT NOT NULL DEFAULT 'DIRECT',
    "supplierSlug" TEXT,
    "giftcardTutorialUrl" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Game_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "email" TEXT,
    "phone" TEXT,
    "passwordHash" TEXT,
    "telegramId" TEXT,
    "telegramUsername" TEXT,
    "telegramChatId" TEXT,
    "telegramNotifications" BOOLEAN NOT NULL DEFAULT false,
    "telegramStartedAt" TIMESTAMP(3),
    "googleId" TEXT,
    "avatarUrl" TEXT,
    "name" TEXT,
    "points" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "isReseller" BOOLEAN NOT NULL DEFAULT false,
    "walletCents" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "lastLoginAt" TIMESTAMP(3),

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PointsLedger" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "orderId" TEXT,
    "type" TEXT NOT NULL,
    "points" INTEGER NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PointsLedger_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WalletTransaction" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "amountCents" INTEGER NOT NULL,
    "balanceAfterCents" INTEGER NOT NULL,
    "relatedOrderId" TEXT,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WalletTransaction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WalletTopUp" (
    "id" TEXT NOT NULL,
    "orderNumber" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "amountCents" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "paymentMethod" TEXT NOT NULL DEFAULT 'KHPAY',
    "paymentRef" TEXT,
    "paymentUrl" TEXT,
    "qrString" TEXT,
    "paymentExpiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "paidAt" TIMESTAMP(3),

    CONSTRAINT "WalletTopUp_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReceiptLog" (
    "id" TEXT NOT NULL,
    "dedupeKey" TEXT NOT NULL,
    "orderNumber" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "lastError" TEXT,
    "sentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ReceiptLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CustomerTelegramNotification" (
    "id" TEXT NOT NULL,
    "dedupeKey" TEXT NOT NULL,
    "orderNumber" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "lastError" TEXT,
    "sentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CustomerTelegramNotification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Product" (
    "id" TEXT NOT NULL,
    "gameId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "bonus" INTEGER NOT NULL DEFAULT 0,
    "priceUsd" DOUBLE PRECISION NOT NULL,
    "priceKhr" DOUBLE PRECISION,
    "resellerPriceUsd" DOUBLE PRECISION,
    "costUsd" DOUBLE PRECISION,
    "lockedMarginPct" DOUBLE PRECISION,
    "badge" TEXT,
    "imageUrl" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "stock" INTEGER,
    "supplierOfferId" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Product_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrderItem" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "bonus" INTEGER NOT NULL DEFAULT 0,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "unitPriceUsd" DOUBLE PRECISION NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OrderItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Order" (
    "id" TEXT NOT NULL,
    "orderNumber" TEXT NOT NULL,
    "gameId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "playerUid" TEXT NOT NULL,
    "serverId" TEXT,
    "playerNickname" TEXT,
    "customerEmail" TEXT,
    "customerPhone" TEXT,
    "amountUsd" DOUBLE PRECISION NOT NULL,
    "amountKhr" DOUBLE PRECISION,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "paymentMethod" TEXT NOT NULL,
    "paymentRef" TEXT,
    "paymentUrl" TEXT,
    "qrString" TEXT,
    "paymentExpiresAt" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "deliveryNote" TEXT,
    "failureReason" TEXT,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "paidAt" TIMESTAMP(3),
    "deliveredAt" TIMESTAMP(3),
    "promoCodeId" TEXT,
    "discountUsd" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "pointsAwarded" BOOLEAN NOT NULL DEFAULT false,
    "pointsDiscountUsd" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "pointsEarned" INTEGER NOT NULL DEFAULT 0,
    "pointsRedeemed" INTEGER NOT NULL DEFAULT 0,
    "stockDecremented" BOOLEAN NOT NULL DEFAULT false,
    "robuxReserved" INTEGER NOT NULL DEFAULT 0,
    "robuxCommitted" BOOLEAN NOT NULL DEFAULT false,
    "supplierOrderNumber" TEXT,
    "userId" TEXT,
    "normalPriceUsd" DOUBLE PRECISION,
    "isResellerOrder" BOOLEAN NOT NULL DEFAULT false,
    "costUsd" DOUBLE PRECISION,
    "costEstimated" BOOLEAN NOT NULL DEFAULT false,
    "paymentGroupId" TEXT,

    CONSTRAINT "Order_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PromoCode" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "discountType" TEXT NOT NULL,
    "discountValue" DOUBLE PRECISION NOT NULL,
    "minOrderUsd" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "maxUses" INTEGER NOT NULL DEFAULT 0,
    "usedCount" INTEGER NOT NULL DEFAULT 0,
    "expiresAt" TIMESTAMP(3),
    "active" BOOLEAN NOT NULL DEFAULT true,
    "applicableProductId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PromoCode_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RateLimitBucket" (
    "key" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 1,
    "windowStart" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RateLimitBucket_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "Admin" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "name" TEXT,
    "role" TEXT NOT NULL DEFAULT 'ADMIN',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastLoginAt" TIMESTAMP(3),
    "failedLoginAttempts" INTEGER NOT NULL DEFAULT 0,
    "lockedUntil" TIMESTAMP(3),
    "totpSecret" TEXT,
    "totpEnabled" BOOLEAN NOT NULL DEFAULT false,
    "totpBackupCodes" TEXT[] DEFAULT ARRAY[]::TEXT[],

    CONSTRAINT "Admin_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Settings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "siteName" TEXT NOT NULL DEFAULT 'SharuStore',
    "logoUrl" TEXT,
    "exchangeRate" DOUBLE PRECISION NOT NULL DEFAULT 4100,
    "supportTelegram" TEXT DEFAULT '@sharustore',
    "supportChannel" TEXT,
    "supportEmail" TEXT,
    "maintenanceMode" BOOLEAN NOT NULL DEFAULT false,
    "maintenanceMessage" TEXT,
    "announcement" TEXT,
    "announcementTone" TEXT DEFAULT 'info',
    "telegramBotToken" TEXT,
    "telegramChatId" TEXT,
    "telegramOrdersThreadId" INTEGER,
    "telegramReportsThreadId" INTEGER,
    "telegramPaymentReviewThreadId" INTEGER,
    "telegramDailyRevenueThreadId" INTEGER,
    "telegramMonthlyRevenueThreadId" INTEGER,
    "telegramGeneralThreadId" INTEGER,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "minRedeemPoints" INTEGER NOT NULL DEFAULT 100,
    "pointsPerUsd" DOUBLE PRECISION NOT NULL DEFAULT 20,
    "pointsRedeemRate" DOUBLE PRECISION NOT NULL DEFAULT 100,
    "receiptTelegramChatId" TEXT,
    "redeemVideoUrl" TEXT,
    "robuxSendPer100Usd" DOUBLE PRECISION,
    "robuxSendPer100ResellerUsd" DOUBLE PRECISION,
    "robuxSendPer100CostUsd" DOUBLE PRECISION,
    "resellerRobuxSendRate" DOUBLE PRECISION,
    "costRobuxSendRate" DOUBLE PRECISION,
    "resellerQuickLoginRate" DOUBLE PRECISION,
    "costQuickLoginRate" DOUBLE PRECISION,

    CONSTRAINT "Settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RevenueReset" (
    "id" SERIAL NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "cutoff" TIMESTAMP(3) NOT NULL,
    "period" TEXT NOT NULL,
    "adminEmail" TEXT,

    CONSTRAINT "RevenueReset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RobuxStock" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "totalRobux" INTEGER NOT NULL DEFAULT 0,
    "reservedRobux" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RobuxStock_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HeroBanner" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "subtitle" TEXT,
    "imageUrl" TEXT NOT NULL,
    "linkUrl" TEXT,
    "ctaLabel" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HeroBanner_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BlogPost" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "excerpt" TEXT,
    "content" TEXT NOT NULL,
    "coverUrl" TEXT,
    "tag" TEXT,
    "published" BOOLEAN NOT NULL DEFAULT false,
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BlogPost_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "adminEmail" TEXT,
    "action" TEXT NOT NULL,
    "targetType" TEXT,
    "targetId" TEXT,
    "details" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BlockedIdentity" (
    "id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BlockedIdentity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GameAccount" (
    "id" TEXT NOT NULL DEFAULT (gen_random_uuid())::text,
    "gameId" TEXT,
    "categoryId" TEXT,
    "title" TEXT NOT NULL,
    "rank" TEXT,
    "description" TEXT,
    "imageUrl" TEXT,
    "priceUsd" DOUBLE PRECISION NOT NULL,
    "priceKhr" DOUBLE PRECISION,
    "sold" BOOLEAN NOT NULL DEFAULT false,
    "archived" BOOLEAN NOT NULL DEFAULT false,
    "stockMode" TEXT NOT NULL DEFAULT 'UNIQUE',
    "stock" INTEGER NOT NULL DEFAULT 1,
    "reservedStock" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "deliveryMode" TEXT NOT NULL DEFAULT 'MANUAL',
    "costUsd" DOUBLE PRECISION,
    "credentials" TEXT,
    "createdAt" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GameAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GameAccountStockItem" (
    "id" TEXT NOT NULL DEFAULT (gen_random_uuid())::text,
    "gameAccountId" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "password" TEXT NOT NULL,
    "notes" TEXT,
    "status" TEXT NOT NULL DEFAULT 'AVAILABLE',
    "orderItemId" TEXT,
    "assignedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GameAccountStockItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GameAccountCategory" (
    "id" TEXT NOT NULL DEFAULT (gen_random_uuid())::text,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "imageUrl" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GameAccountCategory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GameItem" (
    "id" TEXT NOT NULL DEFAULT (gen_random_uuid())::text,
    "gameId" TEXT,
    "categoryId" TEXT,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "imageUrl" TEXT,
    "priceUsd" DOUBLE PRECISION NOT NULL,
    "priceKhr" DOUBLE PRECISION,
    "badge" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "soldOut" BOOLEAN NOT NULL DEFAULT false,
    "stockMode" TEXT NOT NULL DEFAULT 'UNLIMITED',
    "stock" INTEGER NOT NULL DEFAULT 0,
    "reservedStock" INTEGER NOT NULL DEFAULT 0,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "deliveryMode" TEXT NOT NULL DEFAULT 'DIRECT',
    "costUsd" DOUBLE PRECISION,
    "createdAt" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GameItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GameItemCategory" (
    "id" TEXT NOT NULL DEFAULT (gen_random_uuid())::text,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "imageUrl" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "deliveryMode" TEXT NOT NULL DEFAULT 'DIRECT',
    "createdAt" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GameItemCategory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaymentGroup" (
    "id" TEXT NOT NULL,
    "orderNumber" TEXT NOT NULL,
    "amountUsd" DOUBLE PRECISION NOT NULL,
    "amountKhr" DOUBLE PRECISION,
    "paymentMethod" TEXT NOT NULL,
    "paymentRef" TEXT,
    "paymentUrl" TEXT,
    "qrString" TEXT,
    "paymentExpiresAt" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "userId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "paidAt" TIMESTAMP(3),

    CONSTRAINT "PaymentGroup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GameItemOrder" (
    "id" TEXT NOT NULL,
    "orderNumber" TEXT NOT NULL,
    "buyerUsername" TEXT NOT NULL,
    "customerContact" TEXT,
    "amountUsd" DOUBLE PRECISION NOT NULL,
    "amountKhr" DOUBLE PRECISION,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "paymentMethod" TEXT NOT NULL,
    "paymentRef" TEXT,
    "paymentUrl" TEXT,
    "qrString" TEXT,
    "paymentExpiresAt" TIMESTAMP(3),
    "deliveryMode" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "deliveryNote" TEXT,
    "failureReason" TEXT,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "paidAt" TIMESTAMP(3),
    "deliveredAt" TIMESTAMP(3),
    "userId" TEXT,
    "costUsd" DOUBLE PRECISION,
    "costEstimated" BOOLEAN NOT NULL DEFAULT false,
    "paymentGroupId" TEXT,

    CONSTRAINT "GameItemOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GameItemOrderItem" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "gameItemId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "unitPriceUsd" DOUBLE PRECISION NOT NULL,
    "reservedQuantity" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GameItemOrderItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GameAccountOrder" (
    "id" TEXT NOT NULL,
    "orderNumber" TEXT NOT NULL,
    "customerContact" TEXT,
    "amountUsd" DOUBLE PRECISION NOT NULL,
    "amountKhr" DOUBLE PRECISION,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "paymentMethod" TEXT NOT NULL,
    "paymentRef" TEXT,
    "paymentUrl" TEXT,
    "qrString" TEXT,
    "paymentExpiresAt" TIMESTAMP(3),
    "deliveryMode" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "deliveryNote" TEXT,
    "failureReason" TEXT,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "paidAt" TIMESTAMP(3),
    "deliveredAt" TIMESTAMP(3),
    "userId" TEXT,
    "costUsd" DOUBLE PRECISION,
    "costEstimated" BOOLEAN NOT NULL DEFAULT false,
    "paymentGroupId" TEXT,

    CONSTRAINT "GameAccountOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GameAccountOrderItem" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "gameAccountId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "unitPriceUsd" DOUBLE PRECISION NOT NULL,
    "reservedQuantity" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GameAccountOrderItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WelcomePopup" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "version" INTEGER NOT NULL DEFAULT 1,
    "imageUrl" TEXT,
    "title" TEXT NOT NULL DEFAULT '',
    "body" TEXT,
    "bullets" TEXT,
    "telegramUrl" TEXT,
    "buttonLabel" TEXT NOT NULL DEFAULT 'Join Telegram',
    "closeLabel" TEXT NOT NULL DEFAULT 'Close',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WelcomePopup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SignInPopup" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "imageUrl" TEXT,
    "title" TEXT NOT NULL DEFAULT '',
    "body" TEXT,
    "bullets" TEXT,
    "closeLabel" TEXT NOT NULL DEFAULT 'Not now',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SignInPopup_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Game_slug_key" ON "Game"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "User_phone_key" ON "User"("phone");

-- CreateIndex
CREATE UNIQUE INDEX "User_telegramId_key" ON "User"("telegramId");

-- CreateIndex
CREATE UNIQUE INDEX "User_googleId_key" ON "User"("googleId");

-- CreateIndex
CREATE INDEX "PointsLedger_userId_idx" ON "PointsLedger"("userId");

-- CreateIndex
CREATE INDEX "PointsLedger_orderId_idx" ON "PointsLedger"("orderId");

-- CreateIndex
CREATE INDEX "WalletTransaction_userId_createdAt_idx" ON "WalletTransaction"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "WalletTransaction_relatedOrderId_idx" ON "WalletTransaction"("relatedOrderId");

-- CreateIndex
CREATE UNIQUE INDEX "WalletTopUp_orderNumber_key" ON "WalletTopUp"("orderNumber");

-- CreateIndex
CREATE INDEX "WalletTopUp_userId_idx" ON "WalletTopUp"("userId");

-- CreateIndex
CREATE INDEX "WalletTopUp_status_idx" ON "WalletTopUp"("status");

-- CreateIndex
CREATE UNIQUE INDEX "ReceiptLog_dedupeKey_key" ON "ReceiptLog"("dedupeKey");

-- CreateIndex
CREATE INDEX "ReceiptLog_status_createdAt_idx" ON "ReceiptLog"("status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "CustomerTelegramNotification_dedupeKey_key" ON "CustomerTelegramNotification"("dedupeKey");

-- CreateIndex
CREATE INDEX "CustomerTelegramNotification_state_createdAt_idx" ON "CustomerTelegramNotification"("state", "createdAt");

-- CreateIndex
CREATE INDEX "CustomerTelegramNotification_userId_createdAt_idx" ON "CustomerTelegramNotification"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "Product_gameId_active_idx" ON "Product"("gameId", "active");

-- CreateIndex
CREATE INDEX "OrderItem_orderId_idx" ON "OrderItem"("orderId");

-- CreateIndex
CREATE INDEX "OrderItem_productId_idx" ON "OrderItem"("productId");

-- CreateIndex
CREATE UNIQUE INDEX "Order_orderNumber_key" ON "Order"("orderNumber");

-- CreateIndex
CREATE INDEX "Order_status_idx" ON "Order"("status");

-- CreateIndex
CREATE INDEX "Order_createdAt_idx" ON "Order"("createdAt");

-- CreateIndex
CREATE INDEX "Order_customerEmail_idx" ON "Order"("customerEmail");

-- CreateIndex
CREATE INDEX "Order_userId_idx" ON "Order"("userId");

-- CreateIndex
CREATE INDEX "Order_paymentGroupId_idx" ON "Order"("paymentGroupId");

-- CreateIndex
CREATE UNIQUE INDEX "PromoCode_code_key" ON "PromoCode"("code");

-- CreateIndex
CREATE INDEX "RateLimitBucket_windowStart_idx" ON "RateLimitBucket"("windowStart");

-- CreateIndex
CREATE UNIQUE INDEX "Admin_email_key" ON "Admin"("email");

-- CreateIndex
CREATE UNIQUE INDEX "BlogPost_slug_key" ON "BlogPost"("slug");

-- CreateIndex
CREATE INDEX "BlogPost_published_publishedAt_idx" ON "BlogPost"("published", "publishedAt");

-- CreateIndex
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_targetType_targetId_idx" ON "AuditLog"("targetType", "targetId");

-- CreateIndex
CREATE UNIQUE INDEX "BlockedIdentity_type_value_key" ON "BlockedIdentity"("type", "value");

-- CreateIndex
CREATE INDEX "GameAccount_gameId_idx" ON "GameAccount"("gameId");

-- CreateIndex
CREATE INDEX "GameAccount_categoryId_idx" ON "GameAccount"("categoryId");

-- CreateIndex
CREATE INDEX "GameAccountStockItem_gameAccountId_status_idx" ON "GameAccountStockItem"("gameAccountId", "status");

-- CreateIndex
CREATE INDEX "GameAccountStockItem_orderItemId_idx" ON "GameAccountStockItem"("orderItemId");

-- CreateIndex
CREATE UNIQUE INDEX "GameAccountCategory_slug_key" ON "GameAccountCategory"("slug");

-- CreateIndex
CREATE INDEX "GameItem_gameId_idx" ON "GameItem"("gameId");

-- CreateIndex
CREATE INDEX "GameItem_categoryId_idx" ON "GameItem"("categoryId");

-- CreateIndex
CREATE UNIQUE INDEX "GameItemCategory_slug_key" ON "GameItemCategory"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "PaymentGroup_orderNumber_key" ON "PaymentGroup"("orderNumber");

-- CreateIndex
CREATE INDEX "PaymentGroup_status_idx" ON "PaymentGroup"("status");

-- CreateIndex
CREATE INDEX "PaymentGroup_userId_idx" ON "PaymentGroup"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "GameItemOrder_orderNumber_key" ON "GameItemOrder"("orderNumber");

-- CreateIndex
CREATE INDEX "GameItemOrder_status_idx" ON "GameItemOrder"("status");

-- CreateIndex
CREATE INDEX "GameItemOrder_createdAt_idx" ON "GameItemOrder"("createdAt");

-- CreateIndex
CREATE INDEX "GameItemOrder_userId_idx" ON "GameItemOrder"("userId");

-- CreateIndex
CREATE INDEX "GameItemOrder_paymentGroupId_idx" ON "GameItemOrder"("paymentGroupId");

-- CreateIndex
CREATE INDEX "GameItemOrderItem_orderId_idx" ON "GameItemOrderItem"("orderId");

-- CreateIndex
CREATE INDEX "GameItemOrderItem_gameItemId_idx" ON "GameItemOrderItem"("gameItemId");

-- CreateIndex
CREATE UNIQUE INDEX "GameAccountOrder_orderNumber_key" ON "GameAccountOrder"("orderNumber");

-- CreateIndex
CREATE INDEX "GameAccountOrder_status_idx" ON "GameAccountOrder"("status");

-- CreateIndex
CREATE INDEX "GameAccountOrder_createdAt_idx" ON "GameAccountOrder"("createdAt");

-- CreateIndex
CREATE INDEX "GameAccountOrder_userId_idx" ON "GameAccountOrder"("userId");

-- CreateIndex
CREATE INDEX "GameAccountOrder_paymentGroupId_idx" ON "GameAccountOrder"("paymentGroupId");

-- CreateIndex
CREATE INDEX "GameAccountOrderItem_orderId_idx" ON "GameAccountOrderItem"("orderId");

-- CreateIndex
CREATE INDEX "GameAccountOrderItem_gameAccountId_idx" ON "GameAccountOrderItem"("gameAccountId");

-- AddForeignKey
ALTER TABLE "PointsLedger" ADD CONSTRAINT "PointsLedger_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WalletTransaction" ADD CONSTRAINT "WalletTransaction_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WalletTopUp" ADD CONSTRAINT "WalletTopUp_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Product" ADD CONSTRAINT "Product_gameId_fkey" FOREIGN KEY ("gameId") REFERENCES "Game"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_gameId_fkey" FOREIGN KEY ("gameId") REFERENCES "Game"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_promoCodeId_fkey" FOREIGN KEY ("promoCodeId") REFERENCES "PromoCode"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PromoCode" ADD CONSTRAINT "PromoCode_applicableProductId_fkey" FOREIGN KEY ("applicableProductId") REFERENCES "Product"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "GameAccount" ADD CONSTRAINT "GameAccount_gameId_fkey" FOREIGN KEY ("gameId") REFERENCES "Game"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "GameAccount" ADD CONSTRAINT "GameAccount_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "GameAccountCategory"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "GameAccountStockItem" ADD CONSTRAINT "GameAccountStockItem_gameAccountId_fkey" FOREIGN KEY ("gameAccountId") REFERENCES "GameAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GameAccountStockItem" ADD CONSTRAINT "GameAccountStockItem_orderItemId_fkey" FOREIGN KEY ("orderItemId") REFERENCES "GameAccountOrderItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GameItem" ADD CONSTRAINT "GameItem_gameId_fkey" FOREIGN KEY ("gameId") REFERENCES "Game"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "GameItem" ADD CONSTRAINT "GameItem_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "GameItemCategory"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "GameItemOrder" ADD CONSTRAINT "GameItemOrder_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GameItemOrderItem" ADD CONSTRAINT "GameItemOrderItem_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "GameItemOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GameItemOrderItem" ADD CONSTRAINT "GameItemOrderItem_gameItemId_fkey" FOREIGN KEY ("gameItemId") REFERENCES "GameItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GameAccountOrder" ADD CONSTRAINT "GameAccountOrder_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GameAccountOrderItem" ADD CONSTRAINT "GameAccountOrderItem_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "GameAccountOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GameAccountOrderItem" ADD CONSTRAINT "GameAccountOrderItem_gameAccountId_fkey" FOREIGN KEY ("gameAccountId") REFERENCES "GameAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

