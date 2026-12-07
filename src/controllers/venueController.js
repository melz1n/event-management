import * as venueService from '../services/venueService.js';

export const list = async (_req, res) => res.json(await venueService.list());
export const getById = async (req, res) => res.json(await venueService.getById(req.valid.params.id));
export const create = async (req, res) => res.status(201).json(await venueService.create(req.valid.body));
export const update = async (req, res) =>
  res.json(await venueService.update(req.valid.params.id, req.valid.body));
export const remove = async (req, res) => {
  await venueService.remove(req.valid.params.id);
  res.json({ message: 'Площадка удалена' });
};
