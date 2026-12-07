import * as scheduleService from '../services/scheduleService.js';

export const listByEvent = async (req, res) =>
  res.json(await scheduleService.listByEvent(req.valid.params.eventId));
export const create = async (req, res) =>
  res.status(201).json(await scheduleService.create(req.valid.params.eventId, req.valid.body));
export const update = async (req, res) =>
  res.json(await scheduleService.update(req.valid.params.id, req.valid.body));
export const remove = async (req, res) => {
  await scheduleService.remove(req.valid.params.id);
  res.json({ message: 'Пункт расписания удалён' });
};
