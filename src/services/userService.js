import { prisma } from '../config/prisma.js';
import { publicUserSelect } from '../utils/selects.js';

export async function list() {
  const users = await prisma.user.findMany({
    select: { ...publicUserSelect, _count: { select: { registrations: true } } },
    orderBy: { id: 'asc' },
  });
  return users.map(({ _count, ...u }) => ({ ...u, registrationsCount: _count.registrations }));
}
