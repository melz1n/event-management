import { Router } from 'express';
import * as events from '../controllers/eventController.js';
import * as registrations from '../controllers/registrationController.js';
import * as schedule from '../controllers/scheduleController.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { requireRole } from '../middleware/requireRole.js';
import { validate } from '../middleware/validate.js';
import { eventIdParam, idParam } from '../validators/common.js';
import { createEventBody, listEventsQuery, updateEventBody } from '../validators/event.js';
import { createScheduleBody } from '../validators/schedule.js';

const router = Router();
const admin = [requireAuth, requireRole('admin')];

router.get('/', validate({ query: listEventsQuery }), events.list);
router.get('/:id', validate({ params: idParam }), events.getById);
router.post('/', ...admin, validate({ body: createEventBody }), events.create);
router.patch('/:id', ...admin, validate({ params: idParam, body: updateEventBody }), events.update);
router.delete('/:id', ...admin, validate({ params: idParam }), events.remove);

router.get('/:eventId/schedule', validate({ params: eventIdParam }), schedule.listByEvent);
router.post(
  '/:eventId/schedule',
  ...admin,
  validate({ params: eventIdParam, body: createScheduleBody }),
  schedule.create,
);

router.post('/:eventId/registrations', requireAuth, validate({ params: eventIdParam }), registrations.register);
router.get('/:eventId/registrations', ...admin, validate({ params: eventIdParam }), registrations.listParticipants);

export default router;
