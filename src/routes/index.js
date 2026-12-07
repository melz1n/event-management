import { Router } from 'express';
import authRoutes from './auth.routes.js';
import eventRoutes from './event.routes.js';
import registrationRoutes from './registration.routes.js';
import scheduleRoutes from './schedule.routes.js';
import userRoutes from './user.routes.js';
import venueRoutes from './venue.routes.js';

const router = Router();

router.get('/health', (_req, res) => res.json({ status: 'ok', time: new Date().toISOString() }));
router.use('/auth', authRoutes);
router.use('/venues', venueRoutes);
router.use('/events', eventRoutes);
router.use('/schedule', scheduleRoutes);
router.use('/registrations', registrationRoutes);
router.use('/users', userRoutes);

export default router;
