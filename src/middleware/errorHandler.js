import { Prisma } from '@prisma/client';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

export function notFound(req, _res, next) {
  next(ApiError.notFound(`Маршрут ${req.method} ${req.originalUrl} не найден`));
}

export function errorHandler(err, _req, res, _next) {
  let status = 500;
  let message = 'Внутренняя ошибка сервера';
  let details;

  if (err instanceof ApiError) {
    ({ status, message, details } = err);
  } else if (err.type === 'entity.parse.failed') {
    status = 400;
    message = 'Тело запроса содержит некорректный JSON';
  } else if (err.type === 'entity.too.large') {
    status = 400;
    message = 'Тело запроса слишком большое';
  } else if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') [status, message] = [409, 'Запись с такими уникальными значениями уже существует'];
    else if (err.code === 'P2003') [status, message] = [409, 'Операция нарушает связь между данными'];
    else if (err.code === 'P2025') [status, message] = [404, 'Запись не найдена'];
    else if (err.code === 'P2034') [status, message] = [409, 'Конфликт одновременных запросов, повторите попытку'];
  }

  if (status === 500 && env.nodeEnv !== 'test') console.error(err);

  res.status(status).json({ error: { status, message, ...(details && { details }) } });
}
