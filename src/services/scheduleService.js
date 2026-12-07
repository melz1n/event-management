import { prisma } from '../config/prisma.js';
import { ApiError } from '../utils/ApiError.js';

async function getEventOr404(eventId) {
  const event = await prisma.event.findUnique({ where: { id: eventId } });
  if (!event) throw ApiError.notFound('Мероприятие не найдено');
  return event;
}

const assertInsideEvent = (event, { startsAt, endsAt }) => {
  if (startsAt < event.startsAt || endsAt > event.endsAt) {
    throw ApiError.badRequest('Пункт расписания должен укладываться во время проведения мероприятия');
  }
};

export async function listByEvent(eventId) {
  await getEventOr404(eventId);
  return prisma.scheduleItem.findMany({
    where: { eventId },
    orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
  });
}

export async function create(eventId, data) {
  const event = await getEventOr404(eventId);
  assertInsideEvent(event, data);
  return prisma.scheduleItem.create({ data: { ...data, eventId } });
}

export async function update(id, patch) {
  const item = await prisma.scheduleItem.findUnique({ where: { id }, include: { event: true } });
  if (!item) throw ApiError.notFound('Пункт расписания не найден');

  const next = { startsAt: patch.startsAt ?? item.startsAt, endsAt: patch.endsAt ?? item.endsAt };
  if (next.endsAt <= next.startsAt) {
    throw ApiError.badRequest('Ошибка валидации входных данных', [
      { in: 'body', field: 'endsAt', message: 'Окончание должно быть позже начала' },
    ]);
  }
  assertInsideEvent(item.event, next);
  return prisma.scheduleItem.update({ where: { id }, data: patch });
}

export async function remove(id) {
  const item = await prisma.scheduleItem.findUnique({ where: { id } });
  if (!item) throw ApiError.notFound('Пункт расписания не найден');
  await prisma.scheduleItem.delete({ where: { id } });
}
