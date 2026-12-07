import * as eventService from '../services/eventService.js';

export const list = async (req, res) => res.json(await eventService.list(req.valid.query));
export const getById = async (req, res) => res.json(await eventService.getById(req.valid.params.id));
export const create = async (req, res) =>
  res.status(201).json(await eventService.create(req.valid.body, req.user.id));
export const update = async (req, res) =>
  res.json(await eventService.update(req.valid.params.id, req.valid.body));
export const remove = async (req, res) => {
  await eventService.remove(req.valid.params.id);
  res.json({ message: 'Мероприятие удалено' });
};
