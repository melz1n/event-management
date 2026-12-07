import argon2 from 'argon2';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { prisma } from '../config/prisma.js';
import { ApiError } from '../utils/ApiError.js';
import { publicUserSelect } from '../utils/selects.js';

const signToken = (user) =>
  jwt.sign({ sub: String(user.id) }, env.jwtSecret, { algorithm: 'HS256', expiresIn: env.jwtExpiresIn });

export async function register({ email, name, password }) {
  const passwordHash = await argon2.hash(password);
  try {
    return await prisma.user.create({
      data: { email, name, passwordHash, role: 'user' },
      select: publicUserSelect,
    });
  } catch (err) {
    if (err.code === 'P2002') throw ApiError.conflict('Пользователь с таким email уже существует');
    throw err;
  }
}

export async function login({ email, password }) {
  const user = await prisma.user.findUnique({ where: { email } });
  const valid = user ? await argon2.verify(user.passwordHash, password) : false;
  if (!valid) throw ApiError.unauthorized('Неверный email или пароль');

  return {
    accessToken: signToken(user),
    tokenType: 'Bearer',
    expiresIn: env.jwtExpiresIn,
    user: { id: user.id, email: user.email, name: user.name, role: user.role },
  };
}
