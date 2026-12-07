import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { prisma } from '../config/prisma.js';
import { ApiError } from '../utils/ApiError.js';
import { publicUserSelect } from '../utils/selects.js';

export async function requireAuth(req, _res, next) {
  const [scheme, token] = (req.get('Authorization') || '').split(' ');
  if (scheme !== 'Bearer' || !token) {
    throw ApiError.unauthorized('Нужен заголовок Authorization: Bearer <accessToken>');
  }

  let payload;
  try {
    payload = jwt.verify(token, env.jwtSecret, { algorithms: ['HS256'] });
  } catch (err) {
    throw ApiError.unauthorized(
      err.name === 'TokenExpiredError' ? 'Срок действия токена истёк' : 'Недействительный токен',
    );
  }

  const id = Number(payload.sub);
  const user = Number.isInteger(id)
    ? await prisma.user.findUnique({ where: { id }, select: publicUserSelect })
    : null;
  if (!user) throw ApiError.unauthorized('Пользователь токена не найден');

  req.user = user;
  next();
}
