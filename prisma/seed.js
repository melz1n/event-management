import 'dotenv/config';
import argon2 from 'argon2';
import { prisma } from '../src/config/prisma.js';

if (process.env.NODE_ENV === 'production') {
  console.error('Запуск seed в production запрещён');
  process.exit(1);
}

const adminEmail = process.env.SEED_ADMIN_EMAIL || 'admin@example.com';
const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'Admin12345';
const userPassword = process.env.SEED_USER_PASSWORD || 'User12345';

function at(daysFromNow, hour, minute = 0) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + daysFromNow);
  d.setUTCHours(hour - 5, minute, 0, 0);
  return d;
}

async function main() {
  await prisma.registration.deleteMany();
  await prisma.scheduleItem.deleteMany();
  await prisma.event.deleteMany();
  await prisma.venue.deleteMany();
  await prisma.user.deleteMany();

  const [admin, anna, timur] = await Promise.all([
    prisma.user.create({ data: { email: adminEmail, name: 'Администратор', role: 'admin', passwordHash: await argon2.hash(adminPassword) } }),
    prisma.user.create({ data: { email: 'anna@example.com', name: 'Анна Серикова', passwordHash: await argon2.hash(userPassword) } }),
    prisma.user.create({ data: { email: 'timur@example.com', name: 'Тимур Ахметов', passwordHash: await argon2.hash(userPassword) } }),
  ]);

  const hall = await prisma.venue.create({ data: { name: 'Конференц-зал «Алатау»', address: 'пр. Назарбаева, 103, Алматы', capacity: 120, description: 'Основной зал с проектором и звуковым оборудованием' } });
  const lab = await prisma.venue.create({ data: { name: 'Коворкинг «Лаборатория»', address: 'ул. Фурманова, 50, Алматы', capacity: 40, description: 'Небольшая площадка для мастер-классов и встреч' } });
  await prisma.venue.create({ data: { name: 'Актовый зал колледжа', address: 'пр. Назарбаева, 103, Алматы', capacity: 200, description: 'Зал для крупных мероприятий' } });

  const forum = await prisma.event.create({
    data: {
      title: 'IT-форум «Backend 2026»', description: 'Доклады о разработке серверных приложений на Node.js и PostgreSQL',
      startsAt: at(7, 10), endsAt: at(7, 17), capacity: 100, venueId: hall.id, createdById: admin.id,
      scheduleItems: {
        create: [
          { title: 'Открытие форума', speaker: 'Организационный комитет', startsAt: at(7, 10), endsAt: at(7, 10, 30) },
          { title: 'REST API: принципы проектирования', speaker: 'Алия Нурланова', startsAt: at(7, 10, 30), endsAt: at(7, 12) },
          { title: 'Перерыв', startsAt: at(7, 12), endsAt: at(7, 13) },
          { title: 'Prisma ORM на практике', speaker: 'Данияр Исмаилов', startsAt: at(7, 13), endsAt: at(7, 15) },
          { title: 'Безопасность API: JWT и роли', speaker: 'Мадина Касымова', startsAt: at(7, 15), endsAt: at(7, 17) },
        ],
      },
    },
  });
  const workshop = await prisma.event.create({
    data: {
      title: 'Мастер-класс «Git и GitHub с нуля»', description: 'Практическое занятие: репозитории, ветки, pull request',
      startsAt: at(10, 14), endsAt: at(10, 17), capacity: 30, venueId: lab.id, createdById: admin.id,
      scheduleItems: {
        create: [
          { title: 'Основы Git', speaker: 'Ержан Бекеев', startsAt: at(10, 14), endsAt: at(10, 15, 30) },
          { title: 'Работа с GitHub', speaker: 'Ержан Бекеев', startsAt: at(10, 15, 30), endsAt: at(10, 17) },
        ],
      },
    },
  });
  await prisma.event.create({
    data: {
      title: 'День открытых дверей', description: 'Знакомство с колледжем и специальностями',
      startsAt: at(14, 11), endsAt: at(14, 15), capacity: 150, venueId: hall.id, createdById: admin.id,
    },
  });
  await prisma.event.create({
    data: {
      title: 'Хакатон «Умный город»', description: 'Командная разработка за 6 часов',
      startsAt: at(-20, 10), endsAt: at(-20, 16), capacity: 40, venueId: lab.id, createdById: admin.id, status: 'completed',
    },
  });

  await prisma.registration.createMany({
    data: [
      { userId: anna.id, eventId: forum.id },
      { userId: timur.id, eventId: forum.id },
      { userId: anna.id, eventId: workshop.id },
    ],
  });

  console.log('Тестовые данные созданы.');
  console.log(`  admin: ${adminEmail} / ${adminPassword}`);
  console.log(`  user:  anna@example.com, timur@example.com / ${userPassword}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
