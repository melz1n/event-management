process.env.NODE_ENV = 'test';
process.env.AUTH_RATE_LIMIT_MAX = '1000';

import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import argon2 from 'argon2';

const { app } = await import('../src/app.js');
const { prisma } = await import('../src/config/prisma.js');

const suffix = Date.now();
const PASSWORD = 'Passw0rd123';
let server;
let base;
const ctx = {};

async function api(method, path, { token, body, raw } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: {
      ...(body !== undefined || raw ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: raw ?? (body !== undefined ? JSON.stringify(body) : undefined),
  });
  return { status: res.status, body: await res.json() };
}

const iso = (days, hour) => {
  const d = new Date(Date.now() + days * 86400000);
  d.setUTCHours(hour, 0, 0, 0);
  return d.toISOString();
};

async function login(email) {
  const { body } = await api('POST', '/api/auth/login', { body: { email, password: PASSWORD } });
  return body.accessToken;
}

before(async () => {
  server = app.listen(0);
  base = `http://localhost:${server.address().port}`;
  const passwordHash = await argon2.hash(PASSWORD);
  ctx.admin = await prisma.user.create({ data: { email: `autotest_admin_${suffix}@example.com`, name: 'Admin Test', role: 'admin', passwordHash } });
  ctx.adminToken = await login(ctx.admin.email);
});

after(async () => {
  await prisma.event.deleteMany({ where: { venue: { name: { startsWith: 'AUTOTEST' } } } });
  await prisma.venue.deleteMany({ where: { name: { startsWith: 'AUTOTEST' } } });
  await prisma.user.deleteMany({ where: { email: { startsWith: 'autotest_' } } });
  await prisma.$disconnect();
  server.close();
});

describe('Регистрация и вход', () => {
  const email = `autotest_user_${suffix}@example.com`;

  it('POST /api/auth/register создаёт пользователя с ролью user и не возвращает passwordHash', async () => {
    const res = await api('POST', '/api/auth/register', { body: { email, name: 'Тест Пользователь', password: PASSWORD, role: 'admin' } });
    assert.equal(res.status, 201);
    assert.equal(res.body.role, 'user');
    assert.equal(res.body.passwordHash, undefined);
    ctx.user = res.body;
  });

  it('повторная регистрация с тем же email → 409', async () => {
    const res = await api('POST', '/api/auth/register', { body: { email, name: 'Дубликат', password: PASSWORD } });
    assert.equal(res.status, 409);
  });

  it('некорректные данные регистрации → 400 с описанием полей', async () => {
    const res = await api('POST', '/api/auth/register', { body: { email: 'not-email', name: 'A', password: '123' } });
    assert.equal(res.status, 400);
    assert.deepEqual(res.body.error.details.map((d) => d.field).sort(), ['email', 'name', 'password']);
  });

  it('POST /api/auth/login выдаёт JWT', async () => {
    const res = await api('POST', '/api/auth/login', { body: { email, password: PASSWORD } });
    assert.equal(res.status, 200);
    assert.ok(res.body.accessToken.split('.').length === 3);
    ctx.userToken = res.body.accessToken;
  });

  it('неверный пароль → 401', async () => {
    const res = await api('POST', '/api/auth/login', { body: { email, password: 'wrong-password' } });
    assert.equal(res.status, 401);
  });

  it('GET /api/auth/me: без токена 401, с неверным токеном 401, с токеном 200', async () => {
    assert.equal((await api('GET', '/api/auth/me')).status, 401);
    assert.equal((await api('GET', '/api/auth/me', { token: 'abc.def.ghi' })).status, 401);
    const res = await api('GET', '/api/auth/me', { token: ctx.userToken });
    assert.equal(res.status, 200);
    assert.equal(res.body.email, email);
  });
});

describe('Права доступа guest / user / admin', () => {
  const venue = { name: 'AUTOTEST права', address: 'ул. Тестовая, 1', capacity: 50 };

  it('guest: POST /api/venues → 401', async () => {
    assert.equal((await api('POST', '/api/venues', { body: venue })).status, 401);
  });
  it('user: POST /api/venues → 403', async () => {
    assert.equal((await api('POST', '/api/venues', { token: ctx.userToken, body: venue })).status, 403);
  });
  it('user: GET /api/users → 403, admin → 200 без passwordHash', async () => {
    assert.equal((await api('GET', '/api/users', { token: ctx.userToken })).status, 403);
    const res = await api('GET', '/api/users', { token: ctx.adminToken });
    assert.equal(res.status, 200);
    assert.ok(res.body.length >= 2);
    assert.ok(res.body.every((u) => u.passwordHash === undefined));
  });
  it('admin: POST /api/venues → 201', async () => {
    const res = await api('POST', '/api/venues', { token: ctx.adminToken, body: venue });
    assert.equal(res.status, 201);
    ctx.venue = res.body;
  });
});

describe('CRUD мероприятий и связанные запросы', () => {
  const newEvent = () => ({
    title: 'AUTOTEST Конференция', description: 'Описание', startsAt: iso(30, 5), endsAt: iso(30, 11),
    capacity: 2, venueId: ctx.venue.id,
  });

  it('POST /api/events: 201, организатор берётся из токена', async () => {
    const res = await api('POST', '/api/events', { token: ctx.adminToken, body: { ...newEvent(), createdById: 999999 } });
    assert.equal(res.status, 201);
    assert.equal(res.body.createdById, ctx.admin.id);
    assert.equal(res.body.status, 'planned');
    ctx.event = res.body;
  });

  it('POST /api/events: валидация (400), несуществующая площадка (404), вместимость (400)', async () => {
    const t = ctx.adminToken;
    assert.equal((await api('POST', '/api/events', { token: t, body: { title: 'x' } })).status, 400);
    assert.equal((await api('POST', '/api/events', { token: t, body: { ...newEvent(), endsAt: iso(30, 4) } })).status, 400);
    assert.equal((await api('POST', '/api/events', { token: t, body: { ...newEvent(), venueId: 999999 } })).status, 404);
    assert.equal((await api('POST', '/api/events', { token: t, body: { ...newEvent(), capacity: 51, startsAt: iso(31, 5), endsAt: iso(31, 6) } })).status, 400);
  });

  it('пересечение по времени на той же площадке → 409', async () => {
    const res = await api('POST', '/api/events', { token: ctx.adminToken, body: { ...newEvent(), startsAt: iso(30, 10), endsAt: iso(30, 12) } });
    assert.equal(res.status, 409);
  });

  it('GET /api/events (guest): список с пагинацией и фильтрами', async () => {
    const res = await api('GET', `/api/events?venueId=${ctx.venue.id}&limit=5`);
    assert.equal(res.status, 200);
    assert.equal(res.body.meta.total, 1);
    assert.equal(res.body.data[0].venue.id, ctx.venue.id);
    assert.equal((await api('GET', '/api/events?limit=1000')).status, 400);
  });

  it('GET /api/events/:id: связанные данные (площадка, расписание)', async () => {
    const res = await api('GET', `/api/events/${ctx.event.id}`);
    assert.equal(res.status, 200);
    assert.equal(res.body.venue.name, 'AUTOTEST права');
    assert.ok(Array.isArray(res.body.scheduleItems));
    assert.equal((await api('GET', '/api/events/999999')).status, 404);
    assert.equal((await api('GET', '/api/events/abc')).status, 400);
  });

  it('PATCH /api/events/:id: 200; пустое тело 400; user 403', async () => {
    const res = await api('PATCH', `/api/events/${ctx.event.id}`, { token: ctx.adminToken, body: { title: 'AUTOTEST Обновлено' } });
    assert.equal(res.status, 200);
    assert.equal(res.body.title, 'AUTOTEST Обновлено');
    assert.equal((await api('PATCH', `/api/events/${ctx.event.id}`, { token: ctx.adminToken, body: {} })).status, 400);
    assert.equal((await api('PATCH', `/api/events/${ctx.event.id}`, { token: ctx.userToken, body: { title: 'Хак' } })).status, 403);
  });

  it('DELETE /api/venues/:id при наличии мероприятий → 409', async () => {
    assert.equal((await api('DELETE', `/api/venues/${ctx.venue.id}`, { token: ctx.adminToken })).status, 409);
  });

  it('GET /api/venues/:id возвращает площадку с мероприятиями', async () => {
    const res = await api('GET', `/api/venues/${ctx.venue.id}`);
    assert.equal(res.status, 200);
    assert.equal(res.body.events.length, 1);
  });
});

describe('Расписание мероприятия', () => {
  it('POST /api/events/:id/schedule: внутри мероприятия 201, за пределами 400', async () => {
    const ok = await api('POST', `/api/events/${ctx.event.id}/schedule`, {
      token: ctx.adminToken, body: { title: 'Доклад', speaker: 'Спикер', startsAt: iso(30, 5), endsAt: iso(30, 7) },
    });
    assert.equal(ok.status, 201);
    ctx.item = ok.body;
    const bad = await api('POST', `/api/events/${ctx.event.id}/schedule`, {
      token: ctx.adminToken, body: { title: 'Поздний доклад', startsAt: iso(30, 12), endsAt: iso(30, 13) },
    });
    assert.equal(bad.status, 400);
  });

  it('GET /api/events/:id/schedule (guest) → 200', async () => {
    const res = await api('GET', `/api/events/${ctx.event.id}/schedule`);
    assert.equal(res.status, 200);
    assert.equal(res.body.length, 1);
  });

  it('PATCH и DELETE /api/schedule/:id (admin)', async () => {
    const patch = await api('PATCH', `/api/schedule/${ctx.item.id}`, { token: ctx.adminToken, body: { title: 'Доклад 2' } });
    assert.equal(patch.status, 200);
    assert.equal((await api('DELETE', `/api/schedule/${ctx.item.id}`, { token: ctx.userToken })).status, 403);
    assert.equal((await api('DELETE', `/api/schedule/${ctx.item.id}`, { token: ctx.adminToken })).status, 200);
    assert.equal((await api('DELETE', `/api/schedule/${ctx.item.id}`, { token: ctx.adminToken })).status, 404);
  });
});

describe('Запись участников', () => {
  it('guest: POST /api/events/:id/registrations → 401', async () => {
    assert.equal((await api('POST', `/api/events/${ctx.event.id}/registrations`)).status, 401);
  });

  it('user записывается (201), повторная запись 409', async () => {
    const res = await api('POST', `/api/events/${ctx.event.id}/registrations`, { token: ctx.userToken });
    assert.equal(res.status, 201);
    assert.equal(res.body.userId, ctx.user.id);
    ctx.registration = res.body;
    assert.equal((await api('POST', `/api/events/${ctx.event.id}/registrations`, { token: ctx.userToken })).status, 409);
  });

  it('GET /api/registrations/my возвращает записи пользователя со связанным мероприятием', async () => {
    const res = await api('GET', '/api/registrations/my', { token: ctx.userToken });
    assert.equal(res.status, 200);
    assert.equal(res.body[0].event.venue.id, ctx.venue.id);
  });

  it('при заполнении мест → 409; чужую запись отменить нельзя (403)', async () => {
    const mk = async (n) => {
      const email = `autotest_p${n}_${suffix}@example.com`;
      await api('POST', '/api/auth/register', { body: { email, name: `Участник ${n}`, password: PASSWORD } });
      return login(email);
    };
    const t2 = await mk(2);
    const t3 = await mk(3);
    const second = await api('POST', `/api/events/${ctx.event.id}/registrations`, { token: t2 });
    assert.equal(second.status, 201);
    assert.equal((await api('POST', `/api/events/${ctx.event.id}/registrations`, { token: t3 })).status, 409);
    assert.equal((await api('DELETE', `/api/registrations/${ctx.registration.id}`, { token: t2 })).status, 403);
  });

  it('участников видит только admin', async () => {
    assert.equal((await api('GET', `/api/events/${ctx.event.id}/registrations`, { token: ctx.userToken })).status, 403);
    const res = await api('GET', `/api/events/${ctx.event.id}/registrations`, { token: ctx.adminToken });
    assert.equal(res.status, 200);
    assert.equal(res.body.length, 2);
    assert.equal(res.body[0].user.passwordHash, undefined);
  });

  it('владелец отменяет свою запись (200), повторно → 404', async () => {
    assert.equal((await api('DELETE', `/api/registrations/${ctx.registration.id}`, { token: ctx.userToken })).status, 200);
    assert.equal((await api('DELETE', `/api/registrations/${ctx.registration.id}`, { token: ctx.userToken })).status, 404);
  });
});

describe('Удаление и служебные ответы', () => {
  it('DELETE /api/events/:id (admin) → 200, затем 404; площадка удаляется', async () => {
    assert.equal((await api('DELETE', `/api/events/${ctx.event.id}`, { token: ctx.adminToken })).status, 200);
    assert.equal((await api('GET', `/api/events/${ctx.event.id}`)).status, 404);
    assert.equal((await api('DELETE', `/api/venues/${ctx.venue.id}`, { token: ctx.adminToken })).status, 200);
  });

  it('неизвестный маршрут → 404 JSON, некорректный JSON → 400', async () => {
    const nf = await api('GET', '/api/unknown');
    assert.equal(nf.status, 404);
    assert.ok(nf.body.error.message);
    assert.equal((await api('POST', '/api/auth/login', { raw: '{bad json' })).status, 400);
  });
});
