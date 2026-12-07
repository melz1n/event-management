import * as registrationService from '../services/registrationService.js';

export const register = async (req, res) =>
  res.status(201).json(await registrationService.register(req.user.id, req.valid.params.eventId));
export const listMine = async (req, res) => res.json(await registrationService.listMine(req.user.id));
export const listParticipants = async (req, res) =>
  res.json(await registrationService.listParticipants(req.valid.params.eventId));
export const cancel = async (req, res) => {
  await registrationService.cancel(req.valid.params.id, req.user);
  res.json({ message: 'Запись отменена' });
};
