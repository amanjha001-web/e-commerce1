import { Router } from 'express';
import * as profileController from '../../controllers/customer/profile.controller.js';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { requireCustomer } from '../../middlewares/role.middleware.js';
import { upload } from '../../middlewares/upload.middleware.js';

const router = Router();

router.use(authenticate, requireCustomer);

router.get('/', profileController.getProfile);
router.get('/profile', profileController.getProfile);
router.patch('/', profileController.updateProfile);
router.patch('/me', profileController.updateProfile);
router.get('/:userId', profileController.getProfile);
router.patch('/avatar', upload.single('avatar'), profileController.updateAvatar);
router.delete('/avatar', profileController.deleteAvatar);
router.patch('/username', profileController.updateUsername);
router.patch('/email', profileController.updateEmail);
router.post('/request-email-update', profileController.requestEmailUpdate);
router.post('/verify-email-update', profileController.verifyEmailUpdate);
router.post('/gravatar', profileController.fetchGravatar);
router.get('/gravatar', profileController.fetchGravatar);
router.patch('/deactivate', profileController.deactivateAccount);
router.delete('/account', profileController.deleteAccount);

export default router;
