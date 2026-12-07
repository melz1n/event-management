import { Router } from 'express';
import * as ctrl from '../controllers/venueController.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { requireRole } from '../middleware/requireRole.js';
import { validate } from '../middleware/validate.js';
import { idParam } from '../validators/common.js';
import { createVenueBody, updateVenueBody } from '../validators/venue.js';

const router = Router();
const admin = [requireAuth, requireRole('admin')];

router.get('/', ctrl.list);
router.get('/:id', validate({ params: idParam }), ctrl.getById);
router.post('/', ...admin, validate({ body: createVenueBody }), ctrl.create);
router.patch('/:id', ...admin, validate({ params: idParam, body: updateVenueBody }), ctrl.update);
router.delete('/:id', ...admin, validate({ params: idParam }), ctrl.remove);

export default router;
