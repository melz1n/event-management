import * as userService from '../services/userService.js';

export const list = async (_req, res) => {
  res.json(await userService.list());
};
