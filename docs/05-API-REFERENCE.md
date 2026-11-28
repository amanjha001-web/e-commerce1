# 05 - API Reference (auto-extracted from source route files)

> Base URL (production): `https://e-commerce1-zifd.onrender.com/api/v1` | Local: `http://localhost:5000/api/v1`.
> Each section is one file in `server/src/routes`. Paths shown are relative to the mount point listed in the heading's "Mounted at" line (see section 'Route mounting' in 02-BACKEND.md). "Guards" are router-level middlewares (`router.use(...)`) applied to every endpoint in that file.

## `routes/admin/auditLogs.routes.js`

Guards / sub-mounts: `authenticate, requireAdmin`

```text
GET     /   -> auditLogController.getActivityLogs
GET     /:logId   -> auditLogController.getActivityLogById
```

## `routes/admin/banners.routes.js`

Guards / sub-mounts: `authenticate, requireAdmin`

```text
GET     /   -> bannerController.getAllBanners
POST    /   -> upload.single('image'), validate({ body: createBannerSchema }), bannerController.createBanner
GET     /:bannerId   -> bannerController.getBannerById
PATCH   /:bannerId   -> upload.single('image'), validate({ body: updateBannerSchema }), bannerController.updateBanner
PATCH   /:bannerId/status   -> bannerController.toggleBannerStatus
DELETE  /:bannerId   -> bannerController.deleteBanner
```

## `routes/admin/brands.routes.js`

Guards / sub-mounts: `authenticate, requireAdmin`

```text
GET     /   -> (inline handler
GET     /:brandId   -> (inline handler
POST    /   -> (inline handler
PATCH   /:brandId   -> (inline handler
PATCH   /:brandId/status   -> (inline handler
PATCH   /:brandId/logo   -> upload.single('logo'), (inline handler
DELETE  /:brandId/logo   -> (inline handler
DELETE  /:brandId   -> (inline handler
```

## `routes/admin/categories.routes.js`

Guards / sub-mounts: `authenticate, requireAdmin`

```text
GET     /   -> (inline handler
GET     /:categoryId   -> (inline handler
POST    /   -> upload.single('image'), (inline handler
PATCH   /:categoryId   -> upload.single('image'), (inline handler
PATCH   /:categoryId/status   -> (inline handler
DELETE  /:categoryId   -> (inline handler
```

## `routes/admin/coupons.routes.js`

Guards / sub-mounts: `authenticate, requireAdmin`

```text
GET     /   -> couponController.getCoupons
POST    /   -> validate({ body: createCouponSchema }), couponController.createCoupon
GET     /:couponId   -> couponController.getCouponById
PATCH   /:couponId   -> validate({ body: updateCouponSchema }), couponController.updateCoupon
DELETE  /:couponId   -> couponController.deleteCoupon
PATCH   /:couponId/status   -> couponController.toggleCouponStatus
GET     /:couponId/usage   -> couponController.getCouponUsage
```

## `routes/admin/dashboard.routes.js`

Guards / sub-mounts: `authenticate, requireAdmin`

```text
GET     /   -> dashboardController.getDashboard
GET     /analytics   -> dashboardController.getDashboardAnalytics
GET     /recent-orders   -> dashboardController.getRecentOrders
GET     /recent-users   -> dashboardController.getRecentUsers
GET     /top-products   -> dashboardController.getTopProducts
GET     /low-stock   -> dashboardController.getLowStockProducts
```

## `routes/admin/index.js`

Guards / sub-mounts: `'/dashboard', dashboardRoutes`; `'/users', userRoutes`; `'/vendors', vendorRoutes`; `'/vendor-requests', vendorRequestRoutes`; `'/products', productRoutes`; `'/categories', categoryRoutes`; `'/brands', brandRoutes`; `'/orders', orderRoutes`; `'/coupons', couponRoutes`; `'/payments', paymentRoutes`; `'/refunds', refundRoutes`; `'/inventory', inventoryRoutes`; `'/reviews', reviewRoutes`; `'/banners', bannerRoutes`; `'/support', supportRoutes`; `'/support-tickets', supportRoutes`; `'/reports', reportRoutes`; `'/notifications', notificationRoutes`; `'/audit-logs', auditLogRoutes`; `'/activity-logs', auditLogRoutes`; `'/vendor-payouts', payoutRouter`; `'/settings', settingsRouter`; `'/taxes', taxRouter`; `'/shipping-zones', shippingRouter`

_(no direct endpoint declarations; mounting only)_

## `routes/admin/inventory.routes.js`

Guards / sub-mounts: `authenticate, requireAdmin`

```text
GET     /   -> inventoryController.getInventory
GET     /low-stock   -> inventoryController.getLowStockInventory
GET     /out-of-stock   -> inventoryController.getOutOfStockInventory
GET     /:productId   -> inventoryController.getInventoryByProductId
PATCH   /:productId   -> inventoryController.adjustInventoryStock
PATCH   /:productId/adjust   -> inventoryController.adjustInventoryStock
GET     /:productId/movements   -> inventoryController.getInventoryMovements
```

## `routes/admin/orders.routes.js`

Guards / sub-mounts: `authenticate, requireAdmin`

```text
GET     /   -> orderController.getOrders
GET     /refunds   -> (inline handler
GET     /:orderId   -> orderController.getOrderById
GET     /:orderId/history   -> orderController.getOrderById
PATCH   /:orderId/status   -> orderController.updateOrderStatus
PATCH   /:orderId/cancel   -> orderController.cancelOrder
POST    /:orderId/refund   -> orderController.processRefund
PATCH   /:orderId/refund   -> orderController.processRefund
PATCH   /:orderId/shipping   -> orderController.updateOrderShipping
PATCH   /:orderId/return/approve   -> orderController.approveReturn
PATCH   /:orderId/return/reject   -> orderController.rejectReturn
```

## `routes/admin/payments.routes.js`

Guards / sub-mounts: `authenticate, requireAdmin`

```text
GET     /   -> paymentController.getPayments
GET     /:paymentId   -> paymentController.getPaymentById
POST    /:paymentId/refund   -> paymentController.refundPayment
POST    /:paymentId/reconcile   -> paymentController.reconcilePayment
POST    /reconcile   -> paymentController.reconcilePayment
```

## `routes/admin/products.routes.js`

Guards / sub-mounts: `authenticate, requireAdmin`

```text
GET     /   -> productController.getAdminProducts
GET     /pending   -> productController.getPendingProducts
GET     /:productId   -> productController.getProductById
PATCH   /:productId/approve   -> productController.approveProduct
PATCH   /:productId/reject   -> productController.rejectProduct
PATCH   /:productId   -> productController.updateProduct
PATCH   /:productId/status   -> productController.updateProductStatus
DELETE  /:productId   -> productController.deleteProduct
```

## `routes/admin/refunds.routes.js`

Guards / sub-mounts: `authenticate, requireAdmin`

```text
GET     /returns   -> (inline handler
PATCH   /returns/:returnId/approve   -> (inline handler
PATCH   /returns/:returnId/reject   -> (inline handler
GET     /   -> (inline handler
POST    /   -> (inline handler
GET     /:refundId   -> (inline handler
PATCH   /:refundId/approve   -> (inline handler
PATCH   /:refundId/reject   -> (inline handler
```

## `routes/admin/reports.routes.js`

Guards / sub-mounts: `authenticate, requireAdmin`

```text
GET     /   -> reportController.getReports
GET     /summary   -> reportController.getReportSummary
GET     /sales   -> reportController.getSalesReport
GET     /revenue   -> reportController.getRevenueReport
GET     /export   -> reportController.exportReport
```

## `routes/admin/reviews.routes.js`

Guards / sub-mounts: `authenticate, requireAdmin`

```text
GET     /   -> reviewController.getReviews
GET     /reported   -> reviewController.getReportedReviews
GET     /:reviewId   -> reviewController.getReviewById
PATCH   /:reviewId/approve   -> reviewController.approveReview
PATCH   /:reviewId/reject   -> reviewController.rejectReview
PATCH   /:reviewId/status   -> (req, res, next) => {
DELETE  /:reviewId   -> reviewController.deleteReview
```

## `routes/admin/support.routes.js`

Guards / sub-mounts: `authenticate, requireAdmin`

```text
GET     /   -> supportController.getSupportTickets
GET     /tickets   -> supportController.getSupportTickets
GET     /agents   -> supportController.getSupportAgents
GET     /tickets/agents   -> supportController.getSupportAgents
GET     /tickets/:ticketId/history   -> supportController.getTicketHistory
GET     /tickets/:ticketId   -> supportController.getSupportTicketById
POST    /tickets/:ticketId/reply   -> supportController.replyToSupportTicket
POST    /tickets/:ticketId/notes   -> supportController.addInternalNote
PATCH   /tickets/:ticketId/status   -> supportController.updateSupportTicketStatus
PATCH   /tickets/:ticketId/priority   -> supportController.updateSupportTicketPriority
PATCH   /tickets/:ticketId/close   -> withForcedStatus('closed')
PATCH   /tickets/:ticketId/reopen   -> withForcedStatus('open')
PATCH   /tickets/:ticketId/assign   -> supportController.assignSupportTicket
DELETE  /tickets/:ticketId   -> supportController.deleteTicket
GET     /:ticketId/history   -> supportController.getTicketHistory
GET     /:ticketId   -> supportController.getSupportTicketById
POST    /:ticketId/reply   -> supportController.replyToSupportTicket
POST    /:ticketId/notes   -> supportController.addInternalNote
PATCH   /:ticketId/status   -> supportController.updateSupportTicketStatus
PATCH   /:ticketId/priority   -> supportController.updateSupportTicketPriority
PATCH   /:ticketId/close   -> withForcedStatus('closed')
PATCH   /:ticketId/reopen   -> withForcedStatus('open')
PATCH   /:ticketId/assign   -> supportController.assignSupportTicket
DELETE  /:ticketId   -> supportController.deleteTicket
```

## `routes/admin/users.routes.js`

Guards / sub-mounts: `authenticate, requireAdmin`

```text
GET     /   -> userController.getUsers
GET     /:userId   -> userController.getUserById
PATCH   /:userId   -> userController.updateUser
PATCH   /:userId/status   -> userController.updateUserStatus
PUT     /:userId/status   -> userController.updateUserStatus
PATCH   /:userId/toggle-status   -> userController.toggleUserStatus
DELETE  /:userId   -> userController.deleteUser
```

## `routes/admin/vendorRequests.routes.js`

Guards / sub-mounts: `authenticate, requireAdmin`

```text
GET     /   -> requestController.getVendorRequests
GET     /pending   -> requestController.getPendingVendorRequests
GET     /:requestId   -> requestController.getVendorRequestById
PATCH   /:requestId/approve   -> requestController.approveVendorRequest
PATCH   /:requestId/reject   -> requestController.rejectVendorRequest
PATCH   /:requestId/review   -> requestController.reviewVendorRequest
PATCH   /:requestId/restore   -> requestController.restoreVendorRequest
DELETE  /:requestId   -> requestController.deleteVendorRequest
```

## `routes/admin/vendors.routes.js`

Guards / sub-mounts: `authenticate, requireAdmin`

```text
GET     /   -> vendorController.getVendors
GET     /:vendorId   -> vendorController.getVendorById
PATCH   /:vendorId   -> vendorController.updateVendor
PATCH   /:vendorId/status   -> vendorController.toggleVendorStatus
PATCH   /:vendorId/approve   -> vendorController.approveVendor
PATCH   /:vendorId/reject   -> vendorController.rejectVendor
DELETE  /:vendorId   -> vendorController.deleteVendor
```

## `routes/common/auth.routes.js`

```text
POST    /register   -> validate({ body: registerSchema }), authController.register
POST    /login   -> authRateLimiter, validate({ body: loginSchema }), authController.login
POST    /logout   -> optionalAuthenticate, authController.logout
POST    /refresh-token   -> authController.refreshToken
GET     /me   -> authenticate, authController.getCurrentUser
GET     /sessions   -> authenticate, authController.getActiveSessions
POST    /send-verification-otp   -> authController.sendVerificationOTP
POST    /verify-otp   -> validate({ body: otpSchema }), authController.verifyOTP
POST    /verify-email   -> validate({ body: otpSchema }), authController.verifyEmail
POST    /forgot-password   -> authRateLimiter, validate({ body: forgotPasswordSchema }), authController.forgotPassword
POST    /reset-password/:token   -> validate({ body: resetPasswordSchema }), authController.resetPassword
PATCH   /change-password   -> authenticate, validate({ body: changePasswordSchema }), authController.changePassword
POST    /google   -> authController.googleLogin
GET     /check-username/:username   -> authController.checkUsername
GET     /check-email/:email   -> authController.checkEmail
```

## `routes/common/banners.routes.js`

```text
GET     /   -> bannerController.getActiveBanners
GET     /active   -> bannerController.getActiveBanners
GET     /slug/:slug   -> bannerController.getBannerBySlug
GET     /:bannerId   -> bannerController.getBannerById
PATCH   /:bannerId/impression   -> bannerController.incrementImpression
PATCH   /:bannerId/click   -> bannerController.incrementClick
```

## `routes/common/brands.routes.js`

```text
GET     /   -> brandController.getBrands
GET     /slug/:slug   -> brandController.getBrandBySlug
GET     /:brandId   -> brandController.getBrandById
GET     /:brandId/products   -> brandController.getBrandProducts
```

## `routes/common/categories.routes.js`

```text
GET     /   -> categoryController.getCategories
GET     /slug/:slug   -> categoryController.getCategoryBySlug
GET     /:categoryId   -> categoryController.getCategoryById
GET     /:categoryId/products   -> categoryController.getCategoryProducts
```

## `routes/common/chat.routes.js`

Guards / sub-mounts: `authenticate`

```text
GET     /contacts   -> chatController.getAvailableContacts
GET     /conversations   -> chatController.getConversations
POST    /conversations   -> chatController.createConversation
GET     /conversations/:conversationId   -> chatController.getConversationById
DELETE  /conversations/:conversationId   -> chatController.deleteConversation
GET     /conversations/:conversationId/messages   -> chatController.getMessages
POST    /conversations/:conversationId/messages   -> chatController.sendMessage
PATCH   /conversations/:conversationId/read   -> chatController.markConversationAsRead
POST    /conversations/:conversationId/attachments   -> upload.single('file'), chatController.uploadAttachment
PATCH   /messages/:messageId/read   -> chatController.markMessageAsRead
DELETE  /messages/:messageId   -> chatController.deleteMessage
GET     /unread-count   -> chatController.getUnreadCount
```

## `routes/common/coupons.routes.js`

```text
GET     /   -> optionalAuthenticate, getPublicCoupons
GET     /public   -> optionalAuthenticate, getPublicCoupons
POST    /validate   -> optionalAuthenticate, validateCoupon
```

## `routes/common/health.routes.js`

```text
GET     /   -> healthCheck
GET     /ready   -> healthCheck
```

## `routes/common/index.js`

Guards / sub-mounts: `'/auth', authRoutes`; `'/products', productRoutes`; `'/categories', categoryRoutes`; `'/brands', brandRoutes`; `'/search', searchRoutes`; `'/coupons', couponRoutes`; `'/reviews', reviewRoutes`; `'/chat', chatRoutes`; `'/notifications', notificationRoutes`; `'/webhooks', webhookRoutes`; `'/health', healthRoutes`; `'/banners', bannerRoutes`; `'/settings', publicSettingsRoutes`

_(no direct endpoint declarations; mounting only)_

## `routes/common/notifications.routes.js`

Guards / sub-mounts: `authenticate`

```text
GET     /   -> notificationController.getNotifications
POST    /   -> (inline handler
GET     /unread-count   -> notificationController.getUnreadCount
PATCH   /mark-all-read   -> notificationController.markAllAsRead
DELETE  /clear   -> notificationController.clearNotifications
DELETE  /   -> notificationController.clearNotifications
PATCH   /:notificationId/read   -> notificationController.markAsRead
GET     /:notificationId   -> notificationController.getNotificationById
DELETE  /:notificationId   -> notificationController.deleteNotification
```

## `routes/common/products.routes.js`

```text
GET     /   -> productController.getProducts
GET     /search   -> productController.searchProducts
GET     /flash-sale   -> productController.getFlashSaleProducts
GET     /trending   -> productController.getTrendingProducts
GET     /best-sellers   -> productController.getBestSellerProducts
GET     /new-arrivals   -> productController.getNewArrivalProducts
GET     /recently-viewed   -> authenticate, productController.getRecentlyViewed
POST    /:productId/recently-viewed   -> authenticate, productController.addRecentlyViewed
GET     /category/:categoryId   -> productController.getProductsByCategory
GET     /brand/:brandId   -> productController.getProductsByBrand
GET     /:productId/related   -> productController.getRelatedProducts
GET     /:productId   -> productController.getProductById
GET     /:productId/reviews   -> reviewController.getProductReviews
GET     /:productId/reviews/summary   -> reviewController.getProductRatingSummary
POST    /:productId/reviews   -> authenticate, validate({ body: createReviewSchema }), reviewController.createReview
```

## `routes/common/reviews.routes.js`

```text
GET     /my-reviews   -> authenticate, reviewController.getMyReviews
PATCH   /:reviewId   -> authenticate, validate({ body: updateReviewSchema }), reviewController.updateReview
DELETE  /:reviewId   -> authenticate, reviewController.deleteReview
POST    /:reviewId/helpful   -> authenticate, reviewController.markHelpful
DELETE  /:reviewId/helpful   -> authenticate, reviewController.removeHelpful
```

## `routes/common/search.routes.js`

```text
GET     /   -> searchProducts
```

## `routes/common/settings.routes.js`

```text
GET     /   -> getPublicSettings
GET     /public   -> getPublicSettings
```

## `routes/common/webhook.routes.js`

```text
POST    /razorpay   -> razorpayWebhook
```

## `routes/customer/activity.routes.js`

Guards / sub-mounts: `authenticate, requireCustomer`

```text
GET     /recently-viewed   -> activityController.getRecentlyViewed
GET     /reviews   -> activityController.getMyReviews
GET     /summary   -> activityController.getActivitySummary
```

## `routes/customer/addresses.routes.js`

Guards / sub-mounts: `authenticate, requireCustomer`

```text
GET     /   -> addressController.getAddresses
POST    /   -> validate({ body: addressSchema }), addressController.addAddress
GET     /default   -> addressController.getDefaultAddress
GET     /:addressId   -> addressController.getAddressById
PATCH   /:addressId   -> validate({ body: addressSchema.partial() }), addressController.updateAddress
DELETE  /:addressId   -> addressController.deleteAddress
PATCH   /:addressId/default   -> addressController.setDefaultAddress
```

## `routes/customer/cart.routes.js`

Guards / sub-mounts: `authenticate, requireCustomer`

```text
GET     /   -> cartController.getCart
POST    /   -> validate({ body: addToCartSchema }), cartController.addToCart
GET     /validate   -> cartController.validateCart
POST    /coupon   -> validate({ body: applyCouponSchema }), cartController.applyCoupon
DELETE  /coupon   -> cartController.removeCoupon
PATCH   /:productId   -> validate({ body: updateCartItemSchema }), cartController.updateCartItem
DELETE  /:productId   -> cartController.removeCartItem
DELETE  /   -> cartController.clearCart
```

## `routes/customer/index.js`

Guards / sub-mounts: `'/profile', profileRoutes`; `'/addresses', addressRoutes`; `'/cart', cartRoutes`; `'/wishlist', wishlistRoutes`; `'/orders', orderRoutes`; `'/payments', paymentRoutes`; `'/refunds', refundRoutes`; `'/returns', returnRoutes`; `'/reviews', reviewRoutes`; `'/notifications', notificationRoutes`; `'/support', supportRoutes`; `'/activity', activityRoutes`

_(no direct endpoint declarations; mounting only)_

## `routes/customer/notifications.routes.js`

Guards / sub-mounts: `authenticate, requireCustomer`

```text
GET     /   -> notificationController.getNotifications
GET     /unread-count   -> notificationController.getUnreadCount
PATCH   /mark-all-read   -> notificationController.markAllAsRead
DELETE  /clear   -> notificationController.clearNotifications
DELETE  /   -> notificationController.clearNotifications
PATCH   /:notificationId/read   -> notificationController.markAsRead
GET     /:notificationId   -> notificationController.getNotificationById
DELETE  /:notificationId   -> notificationController.deleteNotification
```

## `routes/customer/orders.routes.js`

Guards / sub-mounts: `authenticate, requireCustomer`

```text
POST    /   -> validate({ body: createOrderSchema }), orderController.createOrder
GET     /my-orders   -> orderController.getMyOrders
GET     /:orderId   -> orderController.getOrderById
PATCH   /:orderId/cancel   -> validate({ body: cancelOrderSchema }), orderController.cancelOrder
POST    /:orderId/return   -> validate({ body: returnOrderSchema }), orderController.returnOrder
GET     /:orderId/track   -> orderController.trackOrder
```

## `routes/customer/payments.routes.js`

Guards / sub-mounts: `authenticate, requireCustomer`

```text
POST    /create-order   -> paymentController.createPaymentOrder
POST    /verify   -> validate({ body: verifyPaymentSchema }), paymentController.verifyPayment
GET     /:paymentId   -> paymentController.getPaymentById
GET     /order/:orderId   -> paymentController.getOrderPayment
GET     /:paymentId/status   -> paymentController.getPaymentStatus
POST    /retry   -> paymentController.retryPayment
POST    /:paymentId/refund   -> validate({ body: refundPaymentSchema }), paymentController.requestRefund
```

## `routes/customer/profile.routes.js`

Guards / sub-mounts: `authenticate, requireCustomer`

```text
GET     /   -> profileController.getProfile
GET     /profile   -> profileController.getProfile
PATCH   /   -> profileController.updateProfile
PATCH   /me   -> profileController.updateProfile
GET     /:userId   -> profileController.getProfile
PATCH   /avatar   -> upload.single('avatar'), profileController.updateAvatar
DELETE  /avatar   -> profileController.deleteAvatar
PATCH   /username   -> profileController.updateUsername
PATCH   /email   -> profileController.updateEmail
POST    /request-email-update   -> profileController.requestEmailUpdate
POST    /verify-email-update   -> profileController.verifyEmailUpdate
POST    /gravatar   -> profileController.fetchGravatar
GET     /gravatar   -> profileController.fetchGravatar
PATCH   /deactivate   -> profileController.deactivateAccount
DELETE  /account   -> profileController.deleteAccount
```

## `routes/customer/refunds.routes.js`

Guards / sub-mounts: `authenticate, requireCustomer`

```text
GET     /   -> (inline handler
GET     /:refundId   -> (inline handler
```

## `routes/customer/returns.routes.js`

Guards / sub-mounts: `authenticate, requireCustomer`

```text
GET     /   -> (inline handler
```

## `routes/customer/reviews.routes.js`

Guards / sub-mounts: `authenticate, requireCustomer`

```text
GET     /my-reviews   -> reviewController.getMyReviews
PATCH   /:reviewId   -> validate({ body: updateReviewSchema }), reviewController.updateReview
DELETE  /:reviewId   -> reviewController.deleteReview
POST    /:reviewId/helpful   -> reviewController.markHelpful
DELETE  /:reviewId/helpful   -> reviewController.removeHelpful
```

## `routes/customer/support.routes.js`

Guards / sub-mounts: `authenticate, requireCustomer`

```text
POST    /tickets   -> supportController.createTicket
GET     /tickets   -> supportController.getMyTickets
GET     /tickets/:ticketId   -> supportController.getTicketById
POST    /tickets/:ticketId/messages   -> supportController.addMessage
PATCH   /tickets/:ticketId/close   -> supportController.closeTicket
PATCH   /tickets/:ticketId/reopen   -> supportController.reopenTicket
POST    /   -> supportController.createTicket
GET     /   -> supportController.getMyTickets
GET     /:ticketId   -> supportController.getTicketById
POST    /:ticketId/messages   -> supportController.addMessage
PATCH   /:ticketId/close   -> supportController.closeTicket
PATCH   /:ticketId/reopen   -> supportController.reopenTicket
```

## `routes/customer/wishlist.routes.js`

Guards / sub-mounts: `authenticate, requireCustomer`

```text
GET     /   -> wishlistController.getWishlist
POST    /   -> wishlistController.addToWishlist
DELETE  /:productId   -> wishlistController.removeFromWishlist
DELETE  /   -> wishlistController.clearWishlist
```

## `routes/index.js`

Guards / sub-mounts: `'/common', commonRoutes`; `'/customer', customerRoutes`; `'/vendor', vendorRoutes`; `'/admin', adminRoutes`; `'/super-admin', superAdminRoutes`; `'/superAdmin', superAdminRoutes`; `'/auth', authRoutes`; `'/users', profileRoutes`; `'/products', productRoutes`; `'/categories', categoryRoutes`; `'/brands', brandRoutes`; `'/banners', bannerRoutes`; `'/coupons', couponRoutes`; `'/cart', cartRoutes`; `'/wishlist', wishlistRoutes`; `'/orders', orderRoutes`; `'/payments', paymentRoutes`; `'/reviews', reviewRoutes`; `'/addresses', addressRoutes`; `'/chat', chatRoutes`; `'/notifications', notificationRoutes`; `'/support', supportRoutes`; `'/activity', activityRoutes`; `'/webhooks', webhookRoutes`; `'/health', healthRoutes`; `'/settings', publicSettingsRoutes`; `'/vendor-requests', vendorRequestRoutes`; `'/vendors', publicVendorsRouter`

_(no direct endpoint declarations; mounting only)_

## `routes/superAdmin/admins.routes.js`

Guards / sub-mounts: `authenticate, requireSuperAdmin`

```text
GET     /   -> adminController.getAdmins
POST    /   -> adminController.createAdmin
PATCH   /:adminId   -> adminController.updateAdmin
DELETE  /:adminId   -> adminController.deleteAdmin
```

## `routes/superAdmin/auditLogs.routes.js`

Guards / sub-mounts: `authenticate, requireSuperAdmin`

```text
GET     /   -> auditLogController.getAuditLogs
```

## `routes/superAdmin/index.js`

Guards / sub-mounts: `'/admins', adminRoutes`; `'/roles', roleRoutes`; `'/permissions', permissionRoutes`; `'/settings', settingRoutes`; `'/taxes', taxRoutes`; `'/shipping', shippingRoutes`; `'/audit-logs', auditLogRoutes`

_(no direct endpoint declarations; mounting only)_

## `routes/superAdmin/permissions.routes.js`

Guards / sub-mounts: `authenticate, requireSuperAdmin`

```text
GET     /   -> permissionController.getPermissions
POST    /   -> permissionController.createPermission
```

## `routes/superAdmin/roles.routes.js`

Guards / sub-mounts: `authenticate, requireSuperAdmin`

```text
GET     /   -> roleController.getRoles
POST    /   -> roleController.createRole
PATCH   /:roleId   -> roleController.updateRole
DELETE  /:roleId   -> roleController.deleteRole
```

## `routes/superAdmin/settings.routes.js`

Guards / sub-mounts: `authenticate, requireSuperAdmin`

```text
GET     /   -> settingController.getSettings
PATCH   /   -> settingController.updateSettings
GET     /history   -> settingController.getSettingsHistory
GET     /:key   -> settingController.getSettingByKey
PATCH   /:key   -> settingController.updateSetting
```

## `routes/superAdmin/shipping.routes.js`

Guards / sub-mounts: `authenticate, requireSuperAdmin`

```text
GET     /   -> shippingController.getShippingZones
POST    /   -> shippingController.createShippingZone
GET     /:zoneId   -> shippingController.getShippingZoneById
PATCH   /:zoneId   -> shippingController.updateShippingZone
DELETE  /:zoneId   -> shippingController.deleteShippingZone
PATCH   /:zoneId/status   -> shippingController.updateShippingZoneStatus
```

## `routes/superAdmin/taxes.routes.js`

Guards / sub-mounts: `authenticate, requireSuperAdmin`

```text
GET     /   -> taxController.getTaxes
POST    /   -> taxController.createTax
GET     /:taxId   -> taxController.getTaxById
PATCH   /:taxId   -> taxController.updateTax
DELETE  /:taxId   -> taxController.deleteTax
PATCH   /:taxId/status   -> taxController.updateTaxStatus
```

## `routes/vendor/coupons.routes.js`

Guards / sub-mounts: `authenticate, requireVendor`

```text
GET     /   -> (inline handler
POST    /   -> (inline handler
PATCH   /:couponId   -> (inline handler
DELETE  /:couponId   -> (inline handler
```

## `routes/vendor/earnings.routes.js`

Guards / sub-mounts: `authenticate, requireVendor`

```text
GET     /   -> vendorEarningsController.getEarnings
GET     /summary   -> vendorEarningsController.getEarningsSummary
```

## `routes/vendor/index.js`

Guards / sub-mounts: `'/profile', profileRoutes`; `'/store', storeRoutes`; `'/products', productRoutes`; `'/variants', variantRoutes`; `'/inventory', inventoryRoutes`; `'/orders', orderRoutes`; `'/earnings', earningsRoutes`; `'/payouts', payoutRoutes`; `'/reviews', reviewRoutes`; `'/requests', requestRoutes`; `'/coupons', couponRoutes`; `'/support', supportRoutes`

```text
GET     /dashboard   -> authenticate, requireVendor, vendorStoreController.getDashboard
GET     /stats   -> authenticate, requireVendor, vendorStoreController.getStats
GET     /sales   -> authenticate, requireVendor, vendorStoreController.getSalesReport
```

## `routes/vendor/inventory.routes.js`

Guards / sub-mounts: `authenticate, requireVendor`

```text
GET     /   -> vendorInventoryController.getInventory
GET     /:productId/movements   -> vendorInventoryController.getInventoryMovements
PATCH   /:productId   -> vendorInventoryController.updateInventory
```

## `routes/vendor/orders.routes.js`

Guards / sub-mounts: `authenticate, requireVendor`

```text
GET     /   -> vendorOrderController.getVendorOrders
GET     /:orderId   -> vendorOrderController.getVendorOrderById
PATCH   /:orderId/status   -> vendorOrderController.updateOrderStatus
PATCH   /:orderId/tracking   -> vendorOrderController.updateOrderTracking
```

## `routes/vendor/payouts.routes.js`

Guards / sub-mounts: `authenticate, requireVendor`

```text
GET     /   -> vendorPayoutController.getPayouts
POST    /   -> vendorPayoutController.requestPayout
GET     /:payoutId   -> vendorPayoutController.getPayoutById
```

## `routes/vendor/products.routes.js`

Guards / sub-mounts: `authenticate, requireVendor`

```text
GET     /   -> vendorProductController.getVendorProducts
POST    /   -> validate({ body: createProductSchema }), vendorProductController.createProduct
GET     /:productId   -> checkVendorProductOwnership, vendorProductController.getVendorProductById
PATCH   /:productId   -> checkVendorProductOwnership,
DELETE  /:productId   -> checkVendorProductOwnership, vendorProductController.deleteProduct
PATCH   /:productId/stock   -> checkVendorProductOwnership,
POST    /:productId/images   -> checkVendorProductOwnership,
DELETE  /:productId/images/:imageId   -> checkVendorProductOwnership,
```

## `routes/vendor/profile.routes.js`

Guards / sub-mounts: `authenticate, requireVendor`

```text
GET     /   -> vendorProfileController.getProfile
PATCH   /   -> vendorProfileController.updateProfile
```

## `routes/vendor/requests.routes.js`

Guards / sub-mounts: `authenticate`

```text
POST    /   -> vendorRequestController.createRequest
GET     /me   -> vendorRequestController.getMyRequest
GET     /my-requests   -> vendorRequestController.getMyRequests
PATCH   /:requestId/cancel   -> vendorRequestController.cancelRequest
PATCH   /:requestId   -> vendorRequestController.updateRequest
```

## `routes/vendor/reviews.routes.js`

Guards / sub-mounts: `authenticate, requireVendor`

```text
GET     /   -> vendorReviewController.getVendorReviews
POST    /:reviewId/reply   -> vendorReviewController.replyToReview
```

## `routes/vendor/store.routes.js`

Guards / sub-mounts: `authenticate, requireVendor`

```text
GET     /   -> vendorStoreController.getMyStore
PATCH   /   -> vendorStoreController.updateStore
PATCH   /logo   -> upload.single('logo'), vendorStoreController.updateStoreLogo
PATCH   /banner   -> upload.single('banner'), vendorStoreController.updateStoreBanner
GET     /dashboard   -> vendorStoreController.getDashboard
GET     /stats   -> vendorStoreController.getStats
GET     /sales   -> vendorStoreController.getSalesReport
```

## `routes/vendor/support.routes.js`

Guards / sub-mounts: `authenticate, requireVendor`

```text
GET     /tickets   -> vendorSupportController.getTickets
POST    /tickets   -> vendorSupportController.createTicket
GET     /tickets/:ticketId   -> vendorSupportController.getTicketById
POST    /tickets/:ticketId/messages   -> vendorSupportController.addMessage
PATCH   /tickets/:ticketId/close   -> vendorSupportController.closeTicket
PATCH   /tickets/:ticketId/reopen   -> vendorSupportController.reopenTicket
GET     /   -> vendorSupportController.getTickets
POST    /   -> vendorSupportController.createTicket
GET     /:ticketId   -> vendorSupportController.getTicketById
POST    /:ticketId/messages   -> vendorSupportController.addMessage
PATCH   /:ticketId/close   -> vendorSupportController.closeTicket
PATCH   /:ticketId/reopen   -> vendorSupportController.reopenTicket
```

## `routes/vendor/variants.routes.js`

Guards / sub-mounts: `authenticate, requireVendor`

```text
GET     /product/:productId   -> vendorVariantController.getVariants
POST    /product/:productId   -> vendorVariantController.createVariant
PATCH   /:variantId   -> vendorVariantController.updateVariant
DELETE  /:variantId   -> vendorVariantController.deleteVariant
```

## `routes/index.js` (inline public vendors router mounted at `/vendors`)

```text
GET /vendors/dashboard (vendor auth)
GET /vendors/dashboard/stats (vendor auth)
GET /vendors/dashboard/sales (vendor auth)
GET /vendors/ (approved + active vendors, public)
GET /vendors/:vendorId (id or slug)
GET /vendors/slug/:slug
GET /vendors/:vendorId/products (published, active products)
```
