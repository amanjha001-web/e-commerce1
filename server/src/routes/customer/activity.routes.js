import { Router } from 'express';
import * as activityController from '../../controllers/customer/activity.controller.js';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { requireCustomer } from '../../middlewares/role.middleware.js';

const router = Router();

router.use(authenticate, requireCustomer);

router.get('/recently-viewed', activityController.getRecentlyViewed);
router.get('/reviews', activityController.getMyReviews);
router.get('/summary', activityController.getActivitySummary);

export default router;
