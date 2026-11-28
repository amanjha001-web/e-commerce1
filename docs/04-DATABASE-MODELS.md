# 04 - Database Models (MongoDB / Mongoose)

Auto-extracted from `server/src/models`. Field lists show top-level schema keys (nested objects shown by their key); relationships come from `ref:` entries. See source for validation details.

## Address

File: `server/src/models/Address.model.js`

- **Fields:** `userId`, `fullName`, `phone`, `street`, `apartment`, `city`, `state`, `postalCode`, `country`, `addressType`, `isDefault`
- **References:** `User`
- **Enums:** `addressType = ['home', 'work', 'other']`
- **Indexes:** `{ userId: 1, isDefault: 1 }`

## AuditLog

File: `server/src/models/AuditLog.model.js`

- **Fields:** `userId`, `action`, `resource`, `resourceId`, `ipAddress`, `userAgent`, `changes`, `status`, `details`
- **References:** `User`
- **Enums:** `status = ['SUCCESS', 'FAILURE', 'WARNING']`
- **Indexes:** `{ createdAt: -1 }`

## AuthSession

File: `server/src/models/AuthSession.model.js`

- **Fields:** `sessionId`, `userId`, `portal`, `role`, `tokenFamily`, `refreshTokenHash`, `userAgent`, `ipAddress`, `isRevoked`, `revokedAt`, `revokedReason`, `lastUsedAt`, `expiresAt`
- **References:** `User`
- **Enums:** `portal = ['admin', 'vendor', 'customer']`
- **Indexes:** `{ expiresAt: 1 }, { expireAfterSeconds: 0 }`; `{ userId: 1, portal: 1, isRevoked: 1 }`

## Banner

File: `server/src/models/Banner.model.js`

- **Fields:** `title`, `slug`, `subtitle`, `description`, `buttonText`, `image`, `link`, `position`, `sortOrder`, `isActive`, `startDate`, `endDate`, `impressions`, `clicks`
- **Enums:** `position = ['home_hero', 'home_middle', 'home_bottom', 'category_top', 'sidebar', 'product_page']`
- **Indexes:** `{ isActive: 1, position: 1 }`; `{ isActive: 1, startDate: 1, endDate: 1, sortOrder: 1 }`

## Brand

File: `server/src/models/Brand.model.js`

- **Fields:** `name`, `slug`, `description`, `logo`, `website`, `isActive`
- **Indexes:** `{ isActive: 1 }`

## Cart

File: `server/src/models/Cart.model.js`

- **Fields:** `type`, `min`, `userId`, `user`, `items`, `coupon`, `totalAmount`, `discountAmount`, `finalAmount`
- **References:** `Product`, `ProductVariant`, `User`
- **Enums:** `discountType = ['percentage', 'fixed']`

## Category

File: `server/src/models/Category.model.js`

- **Fields:** `name`, `slug`, `description`, `image`, `icon`, `parent`, `isActive`, `sortOrder`
- **References:** `Category`
- **Indexes:** `{ isActive: 1 }`

## Conversation

File: `server/src/models/Conversation.model.js`

- **Fields:** `participants`, `lastMessage`, `unreadCounts`
- **References:** `User`, `Message`
- **Indexes:** `{ participants: 1 }`

## Coupon

File: `server/src/models/Coupon.model.js`

- **Fields:** `code`, `description`, `discountType`, `discountAmount`, `minPurchaseAmount`, `maxDiscountAmount`, `startDate`, `expiryDate`, `usageLimit`, `usageLimitPerUser`, `usageCount`, `vendorId`, `applicableCategories`, `applicableProducts`, `isActive`, `isPublic`
- **References:** `Vendor`, `Category`, `Product`
- **Enums:** `discountType = ['percentage', 'fixed']`
- **Indexes:** `{ isActive: 1, isPublic: 1, expiryDate: 1 }`; `{ isActive: 1, expiryDate: 1 }`

## CouponUsage

File: `server/src/models/CouponUsage.model.js`

- **Fields:** `couponId`, `userId`, `orderId`, `discountAmount`
- **References:** `Coupon`, `User`, `Order`
- **Indexes:** `{ couponId: 1, userId: 1 }`

## Inventory

File: `server/src/models/Inventory.model.js`

- **Fields:** `productId`, `variantId`, `vendorId`, `quantity`, `reservedQuantity`, `lowStockThreshold`, `isOutOfStock`
- **References:** `Product`, `ProductVariant`, `Vendor`
- **Indexes:** `{ quantity: 1 }`

## Message

File: `server/src/models/Message.model.js`

- **Fields:** `conversationId`, `sender`, `recipient`, `content`, `attachments`, `isRead`, `readAt`
- **References:** `Conversation`, `User`
- **Indexes:** `{ conversationId: 1, createdAt: 1 }`

## Notification

File: `server/src/models/Notification.model.js`

- **Fields:** `userId`, `title`, `message`, `type`, `link`, `data`, `isRead`
- **References:** `User`
- **Enums:** `type = ['order', 'payment', 'product', 'vendor', 'system', 'chat', 'promotion', 'general']`
- **Indexes:** `{ userId: 1, isRead: 1, createdAt: -1 }`

## Order

File: `server/src/models/Order.model.js`

- **Fields:** `type`, `orderNumber`, `userId`, `items`, `shippingAddress`, `paymentMethod`, `paymentStatus`, `paymentId`, `orderStatus`, `subtotal`, `taxPrice`, `shippingPrice`, `discountAmount`, `totalAmount`, `coupon`, `isPaid`, `paidAt`, `isDelivered`, `deliveredAt`, `tracking`, `cancellation`, `returnRequest`, `statusHistory`
- **References:** `Product`, `ProductVariant`, `Vendor`, `User`, `Payment`
- **Enums:** `status = ['none', 'requested', 'approved', 'rejected']`
- **Indexes:** `{ userId: 1, createdAt: -1 }`; `{ 'items.vendorId': 1 }`

## OrderItem

File: `server/src/models/OrderItem.model.js`

- **Fields:** `orderId`, `productId`, `variantId`, `vendorId`, `name`, `price`, `quantity`, `total`
- **References:** `Order`, `Product`, `ProductVariant`, `Vendor`

## Payment

File: `server/src/models/Payment.model.js`

- **Fields:** `orderId`, `userId`, `amount`, `currency`, `paymentMethod`, `status`, `razorpayOrderId`, `razorpayPaymentId`, `razorpaySignature`, `isVerified`, `failureReason`, `metadata`
- **References:** `Order`, `User`
- **Indexes:** `{ orderId: 1, status: 1 }`

## Permission

File: `server/src/models/Permission.model.js`

- **Fields:** `name`, `code`, `module`, `description`

## Product

File: `server/src/models/Product.model.js`

- **Fields:** `name`, `slug`, `description`, `shortDescription`, `vendorId`, `category`, `brand`, `price`, `compareAtPrice`, `discountPercentage`, `stock`, `sku`, `images`, `status`, `rejectionReason`, `rating`, `numReviews`, `isActive`, `isFeatured`, `isTrending`, `isFlashSale`, `isBestSeller`, `isNewArrival`, `tags`, `attributes`, `hasVariants`
- **References:** `Vendor`, `Category`, `Brand`
- **Indexes:** `{ name: 'text', description: 'text', tags: 'text' }`; `{ status: 1, isActive: 1 }`; `{ category: 1, status: 1 }`; `{ brand: 1, status: 1 }`; `{ price: 1 }`

## ProductReview

File: `server/src/models/ProductReview.model.js`

- **Fields:** `productId`, `userId`, `vendorId`, `rating`, `title`, `comment`, `images`, `status`, `helpfulCount`, `helpfulUsers`, `vendorReply`, `isVerifiedPurchase`, `rejectionReason`
- **References:** `Product`, `User`, `Vendor`
- **Enums:** `status = ['pending', 'approved', 'rejected']`
- **Indexes:** `{ productId: 1, userId: 1 }, { unique: true }`

## ProductVariant

File: `server/src/models/ProductVariant.model.js`

- **Fields:** `productId`, `title`, `sku`, `price`, `compareAtPrice`, `stock`, `attributes`, `image`, `isActive`
- **References:** `Product`
- **Indexes:** `{ productId: 1, sku: 1 }`

## RecentlyViewed

File: `server/src/models/RecentlyViewed.model.js`

- **Fields:** `userId`, `productId`, `viewedAt`
- **References:** `User`, `Product`
- **Indexes:** `{ userId: 1, productId: 1 }, { unique: true }`; `{ userId: 1, viewedAt: -1 }`

## Refund

File: `server/src/models/Refund.model.js`

- **Fields:** `orderId`, `paymentId`, `userId`, `amount`, `reason`, `status`, `razorpayRefundId`, `processedBy`, `processedAt`, `adminNotes`, `rejectionReason`
- **References:** `Order`, `Payment`, `User`

## ReturnRequest

File: `server/src/models/ReturnRequest.model.js`

- **Fields:** `orderId`, `userId`, `items`, `reason`, `status`, `adminNotes`, `actionedBy`, `actionedAt`
- **References:** `Order`, `User`, `Product`
- **Enums:** `status = ['pending', 'approved', 'rejected', 'completed']`

## Role

File: `server/src/models/Role.model.js`

- **Fields:** `name`, `code`, `description`, `permissions`, `isSystem`
- **References:** `Permission`

## Shipment

File: `server/src/models/Shipment.model.js`

- **Fields:** `orderId`, `vendorId`, `trackingNumber`, `carrier`, `trackingUrl`, `status`, `shippedAt`, `estimatedDeliveryDate`, `deliveredAt`
- **References:** `Order`, `Vendor`
- **Enums:** `status = ['pending', 'shipped', 'in_transit', 'out_for_delivery', 'delivered', 'failed']`

## ShippingZone

File: `server/src/models/ShippingZone.model.js`

- **Fields:** `name`, `countries`, `states`, `postalCodes`, `rate`, `freeShippingThreshold`, `estimatedDays`, `isActive`

## StockMovement

File: `server/src/models/StockMovement.model.js`

- **Fields:** `productId`, `variantId`, `vendorId`, `type`, `quantity`, `previousStock`, `newStock`, `reason`, `referenceId`, `performedBy`
- **References:** `Product`, `ProductVariant`, `Vendor`, `User`
- **Enums:** `type = ['IN', 'OUT', 'ADJUSTMENT', 'RETURN', 'CANCELLED_ORDER']`
- **Indexes:** `{ productId: 1, createdAt: -1 }`

## SupportTicket

File: `server/src/models/SupportTicket.model.js`

- **Fields:** `type`, `default`, `ticketId`, `userId`, `vendorId`, `vendorStoreName`, `requesterRole`, `subject`, `category`, `description`, `orderId`, `orderNumber`, `priority`, `status`, `assignedTo`, `messages`, `internalNotes`, `resolution`, `resolvedAt`
- **References:** `User`, `Vendor`, `Order`
- **Enums:** `requesterRole = ['customer', 'vendor', 'admin']`; `category = ['order', 'payment', 'product', 'account', 'delivery', 'payout', 'general']`; `priority = ['low', 'medium', 'high', 'urgent']`; `status = ['open', 'pending', 'in_progress', 'waiting_for_customer', 'resolved', 'closed']`
- **Indexes:** `{ userId: 1, status: 1 }`

## Tax

File: `server/src/models/Tax.model.js`

- **Fields:** `name`, `code`, `type`, `description`, `rate`, `country`, `state`, `isCompound`, `isActive`

## User

File: `server/src/models/User.model.js`

- **Fields:** `name`, `fullName`, `username`, `email`, `password`, `role`, `roles`, `avatar`, `phone`, `gender`, `dateOfBirth`, `bio`, `pendingEmail`, `googleId`, `isEmailVerified`, `isActive`, `vendorId`, `refreshToken`, `passwordResetToken`, `passwordResetExpires`, `emailVerificationToken`, `emailVerificationExpires`, `otp`, `otpExpires`, `lastLogin`, `notificationsSynced`
- **References:** `Role`, `Vendor`
- **Enums:** `gender = ['male', 'female', 'other', 'prefer_not_to_say', '']`
- **Indexes:** `{ role: 1 }`

## Vendor

File: `server/src/models/Vendor.model.js`

- **Fields:** `userId`, `storeName`, `slug`, `description`, `logo`, `banner`, `phone`, `email`, `website`, `businessType`, `address`, `businessDetails`, `commissionRate`, `status`, `isActive`, `rating`, `numReviews`, `rejectionReason`
- **References:** `User`
- **Indexes:** `{ status: 1 }`

## VendorEarnings

File: `server/src/models/VendorEarnings.model.js`

- **Fields:** `vendorId`, `totalRevenue`, `totalCommission`, `netEarnings`, `availableBalance`, `pendingBalance`, `totalWithdrawn`
- **References:** `Vendor`

## VendorPayout

File: `server/src/models/VendorPayout.model.js`

- **Fields:** `vendorId`, `amount`, `currency`, `status`, `paymentMethod`, `bankDetails`, `transactionReference`, `notes`, `processedBy`, `processedAt`
- **References:** `Vendor`, `User`
- **Enums:** `status = ['PENDING', 'PROCESSING', 'PAID', 'REJECTED', 'CANCELLED']`
- **Indexes:** `{ vendorId: 1, status: 1 }`

## VendorRequest

File: `server/src/models/VendorRequest.model.js`

- **Fields:** `userId`, `storeName`, `shopName`, `businessName`, `email`, `phone`, `description`, `businessAddress`, `website`, `address`, `bankDetails`, `businessType`, `taxId`, `status`, `reviewNotes`, `rejectionReason`, `reviewedBy`, `reviewedAt`, `isDeleted`
- **References:** `User`
- **Indexes:** `{ userId: 1, status: 1 }`; `{ status: 1 }`

## Wishlist

File: `server/src/models/Wishlist.model.js`

- **Fields:** `userId`, `user`, `products`
- **References:** `User`, `Product`

