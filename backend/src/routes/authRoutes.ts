import { Router } from 'express';
import * as authController from '../controllers/authController.js';
import { authenticate } from '../middlewares/auth.js';
import { authRateLimiter } from '../middlewares/rateLimiter.js';
import { validate } from '../middlewares/validate.js';
import {
  demoLoginSchema,
  loginSchema,
  refreshSchema,
  unlockSchema,
} from '../validators/authValidators.js';

const router = Router();

router.post('/login', authRateLimiter, validate({ body: loginSchema }), authController.login);
router.post('/demo-login', authRateLimiter, validate({ body: demoLoginSchema }), authController.demoLogin);
router.post('/refresh', validate({ body: refreshSchema }), authController.refresh);
router.post('/logout', authenticate({ allowLocked: true }), authController.logout);
router.post('/lock', authenticate(), authController.lock);
router.post('/unlock', authRateLimiter, authenticate({ allowLocked: true }), validate({ body: unlockSchema }), authController.unlock);
router.get('/me', authenticate(), authController.me);

export default router;
