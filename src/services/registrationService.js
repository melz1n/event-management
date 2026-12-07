import { prisma } from '../config/prisma.js';
import { ApiError } from '../utils/ApiError.js';
import { publicUserSelect } from '../utils/selects.js';

const eventBrief = {
  select: {
    id: true, title: true, startsAt: true, endsAt: true, status: true,
    venue: { select: { id: true, name: true, address: true } },
  },
};

export function register(userId, eventId) {
  return prisma.$transaction(
    async (tx) => {
      const event = await tx.event.findUnique({
        where: { id: eventId },
        include: { _count: { select: { registrations: true } } },
      });
      if (!event) throw ApiError.notFound('Мероприятие не найдено');
      if (event.status !== 'planned') throw ApiError.conflict('Запись доступна только на запланированные мероприятия');
      if (event.startsAt <= new Date()) throw ApiError.conflict('Мероприятие уже началось, запись закрыта');
      if (event._count.registrations >= event.capacity) throw ApiError.conflict('Свободных мест нет');

      try {
        return await tx.registration.create({ data: { userId, eventId }, include: { event: eventBrief } });
      } catch (err) {
        if (err.code === 'P2002') throw ApiError.conflict('Пользователь уже записан на это мероприятие');
        throw err;
      }
    },
    { isolationLevel: 'Serializable' },
  );
}

export const listMine = (userId) =>
  prisma.registration.findMany({
    where: { userId },
    include: { event: eventBrief },
    orderBy: { event: { startsAt: 'asc' } },
  });

export async function listParticipants(eventId) {
  const event = await prisma.event.findUnique({ where: { id: eventId }, select: { id: true } });
  if (!event) throw ApiError.notFound('Мероприятие не найдено');
  return prisma.registration.findMany({
    where: { eventId },
    include: { user: { select: publicUserSelect } },
    orderBy: { createdAt: 'asc' },
  });
}

export async function cancel(id, user) {
  const registration = await prisma.registration.findUnique({ where: { id } });
  if (!registration) throw ApiError.notFound('Запись не найдена');
  if (registration.userId !== user.id && user.role !== 'admin') throw ApiError.forbidden('Нельзя отменить чужую запись');
  await prisma.registration.delete({ where: { id } });
}
