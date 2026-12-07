import { Router } from 'express';
import * as ctrl from '../controllers/registrationController.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { validate } from '../middleware/validate.js';
import { idParam } from '../validators/common.js';

const router = Router();

router.get('/my', requireAuth, ctrl.listMine);
router.delete('/:id', requireAuth, validate({ params: idParam }), ctrl.cancel);

export default router;
