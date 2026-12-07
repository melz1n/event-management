import * as authService from '../services/authService.js';

export const register = async (req, res) => {
  const user = await authService.register(req.valid.body);
  res.status(201).json(user);
};

export const login = async (req, res) => {
  res.json(await authService.login(req.valid.body));
};

export const me = (req, res) => {
  res.json(req.user);
};
