import { prisma } from '../config/prisma.js';
import { ApiError } from '../utils/ApiError.js';

export async function list() {
  const venues = await prisma.venue.findMany({
    orderBy: { name: 'asc' },
    include: { _count: { select: { events: true } } },
  });
  return venues.map(({ _count, ...v }) => ({ ...v, eventsCount: _count.events }));
}

export async function getById(id) {
  const venue = await prisma.venue.findUnique({
    where: { id },
    include: {
      events: {
        select: { id: true, title: true, startsAt: true, endsAt: true, status: true, capacity: true },
        orderBy: { startsAt: 'asc' },
      },
    },
  });
  if (!venue) throw ApiError.notFound('Площадка не найдена');
  return venue;
}

export const create = (data) => prisma.venue.create({ data });

export async function update(id, patch) {
  await getById(id);
  if (patch.capacity !== undefined) {
    const { _max } = await prisma.event.aggregate({
      where: { venueId: id, status: { not: 'cancelled' } },
      _max: { capacity: true },
    });
    if (_max.capacity && patch.capacity < _max.capacity) {
      throw ApiError.conflict(`Вместимость меньше, чем у мероприятия на этой площадке (${_max.capacity})`);
    }
  }
  return prisma.venue.update({ where: { id }, data: patch });
}

export async function remove(id) {
  await getById(id);
  const events = await prisma.event.count({ where: { venueId: id } });
  if (events > 0) throw ApiError.conflict(`Нельзя удалить площадку: с ней связано мероприятий — ${events}`);
  await prisma.venue.delete({ where: { id } });
}
