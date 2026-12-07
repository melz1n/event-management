import { Router } from 'express';
import * as ctrl from '../controllers/scheduleController.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { requireRole } from '../middleware/requireRole.js';
import { validate } from '../middleware/validate.js';
import { idParam } from '../validators/common.js';
import { updateScheduleBody } from '../validators/schedule.js';

const router = Router();
const admin = [requireAuth, requireRole('admin')];

router.patch('/:id', ...admin, validate({ params: idParam, body: updateScheduleBody }), ctrl.update);
router.delete('/:id', ...admin, validate({ params: idParam }), ctrl.remove);

export default router;
