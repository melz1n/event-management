import { prisma } from '../config/prisma.js';
import { ApiError } from '../utils/ApiError.js';

const listInclude = {
  venue: { select: { id: true, name: true, address: true } },
  _count: { select: { registrations: true } },
};

const shape = ({ _count, ...event }) => ({ ...event, registrationsCount: _count.registrations });

export async function list({ page, limit, status, venueId, from, to, search }) {
  const where = {
    ...(status && { status }),
    ...(venueId && { venueId }),
    ...((from || to) && { startsAt: { ...(from && { gte: from }), ...(to && { lte: to }) } }),
    ...(search && { title: { contains: search, mode: 'insensitive' } }),
  };
  const [total, events] = await Promise.all([
    prisma.event.count({ where }),
    prisma.event.findMany({
      where,
      include: listInclude,
      orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
      skip: (page - 1) * limit,
      take: limit,
    }),
  ]);
  return { data: events.map(shape), meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
}

export async function getById(id) {
  const event = await prisma.event.findUnique({
    where: { id },
    include: {
      venue: true,
      createdBy: { select: { id: true, name: true } },
      scheduleItems: { orderBy: [{ startsAt: 'asc' }, { id: 'asc' }] },
      _count: { select: { registrations: true } },
    },
  });
  if (!event) throw ApiError.notFound('Мероприятие не найдено');
  return shape(event);
}

async function assertVenueFree({ venueId, startsAt, endsAt, excludeId }) {
  const clash = await prisma.event.findFirst({
    where: {
      venueId,
      status: { not: 'cancelled' },
      ...(excludeId && { id: { not: excludeId } }),
      startsAt: { lt: endsAt },
      endsAt: { gt: startsAt },
    },
    select: { id: true, title: true },
  });
  if (clash) {
    throw ApiError.conflict(`Площадка занята в это время: «${clash.title}» (id ${clash.id})`);
  }
}

async function getVenueOr404(venueId) {
  const venue = await prisma.venue.findUnique({ where: { id: venueId } });
  if (!venue) throw ApiError.notFound('Площадка не найдена');
  return venue;
}

const assertFitsVenue = (capacity, venue) => {
  if (capacity > venue.capacity) {
    throw ApiError.badRequest(`Вместимость мероприятия больше вместимости площадки (${venue.capacity})`);
  }
};

export async function create(data, userId) {
  const venue = await getVenueOr404(data.venueId);
  assertFitsVenue(data.capacity, venue);
  await assertVenueFree(data);
  const event = await prisma.event.create({ data: { ...data, createdById: userId }, include: listInclude });
  return shape(event);
}

export async function update(id, patch) {
  const current = await prisma.event.findUnique({
    where: { id },
    include: { _count: { select: { registrations: true } } },
  });
  if (!current) throw ApiError.notFound('Мероприятие не найдено');

  const next = { ...current, ...patch };
  if (next.endsAt <= next.startsAt) throw ApiError.badRequest(
    'Ошибка валидации входных данных',
    [{ in: 'body', field: 'endsAt', message: 'Окончание должно быть позже начала' }],
  );

  const venue = await getVenueOr404(next.venueId);
  assertFitsVenue(next.capacity, venue);
  if (next.capacity < current._count.registrations) {
    throw ApiError.conflict(`Вместимость меньше числа записавшихся участников (${current._count.registrations})`);
  }
  if (next.status !== 'cancelled') await assertVenueFree({ ...next, excludeId: id });

  if (patch.startsAt || patch.endsAt) {
    const outside = await prisma.scheduleItem.count({
      where: { eventId: id, OR: [{ startsAt: { lt: next.startsAt } }, { endsAt: { gt: next.endsAt } }] },
    });
    if (outside > 0) throw ApiError.conflict('Пункты расписания выходят за новые границы мероприятия');
  }

  const event = await prisma.event.update({ where: { id }, data: patch, include: listInclude });
  return shape(event);
}

export async function remove(id) {
  await getById(id);
  await prisma.event.delete({ where: { id } });
}
