import { Router } from 'express';
import * as ctrl from '../controllers/userController.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { requireRole } from '../middleware/requireRole.js';

const router = Router();

router.get('/', requireAuth, requireRole('admin'), ctrl.list);

export default router;
