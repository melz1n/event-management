# Расписание мероприятий — REST API

Курсовая работа по ПМ4 «Разработка браузерных приложений»  
Тема: **«Разработка REST API для системы управления мероприятиями»**  
Специальность 06130100 «Программное обеспечение (по видам)», ТОО «Колледж Хекслет»

Серверное приложение: мероприятия, площадки, расписание и участники. Регистрация и вход пользователей, JWT, роли `user` и `admin`, CRUD, связанные запросы Prisma, валидация и централизованная обработка ошибок. В комплекте — веб-интерфейс (клиент к этому API), который открывается по адресу `http://localhost:3000`.

## Технологии

Node.js (JavaScript, ES Modules), Express.js 5, Prisma ORM 6, PostgreSQL, JWT (`jsonwebtoken`), хеширование паролей Argon2id (`argon2`), валидация `zod`, `helmet`, `cors`, `express-rate-limit`, тесты `node:test`.

## Структура проекта

```
├── prisma/
│   ├── schema.prisma        # модели БД (User, Venue, Event, ScheduleItem, Registration)
│   └── seed.js              # тестовые данные
├── src/
│   ├── config/              # env.js (переменные окружения), prisma.js (клиент БД)
│   ├── routes/              # URL и подключение middleware
│   ├── controllers/         # разбор запроса, формирование ответа
│   ├── services/            # бизнес-логика и работа с Prisma
│   ├── middleware/          # requireAuth, requireRole, validate, errorHandler
│   ├── validators/          # схемы проверки входных данных (zod)
│   ├── utils/               # ApiError, выборки полей
│   ├── app.js               # настройка Express
│   └── server.js            # запуск сервера
├── public/                  # веб-интерфейс (HTML, CSS, JS)
├── tests/api.test.js        # автотесты API
├── docs/er-diagram.png      # ER-диаграмма
├── .env.example  .gitignore  package.json
```

Поток обработки запроса: **Route → (requireAuth → requireRole → validate) → Controller → Service → Prisma → PostgreSQL**.

## ER-диаграмма

![ER-диаграмма](docs/er-diagram.png)

- `Venue` 1 : N `Event` — на площадке проходит много мероприятий (`Event.venueId`, `ON DELETE RESTRICT`).
- `User` 1 : N `Event` — администратор-организатор (`Event.createdById`, значение берётся из токена).
- `Event` 1 : N `ScheduleItem` — программа мероприятия (`ON DELETE CASCADE`).
- `User` N : M `Event` через `Registration` — участники; пара `(userId, eventId)` уникальна.

## Быстрый старт

### 1. Установка Node.js и PostgreSQL

- Node.js 20 или новее: https://nodejs.org (проверка: `node -v`).
- PostgreSQL 14 или новее: https://www.postgresql.org/download/ (запомните пароль пользователя `postgres`).

### 2. Зависимости

```bash
git clone <ссылка-на-ваш-репозиторий>
cd event-management-api
npm install
```

### 3. Создание базы данных

```bash
psql -U postgres -c "CREATE DATABASE events_db;"
```

(или создайте базу `events_db` в pgAdmin).

### 4. Файл `.env`

```bash
cp .env.example .env        # Windows (cmd): copy .env.example .env
```

Откройте `.env` и укажите пароль PostgreSQL в `DATABASE_URL`, а в `JWT_SECRET` — длинную случайную строку.

### 5. Миграции Prisma (создание таблиц)

```bash
npx prisma migrate dev --name init
```

Команда создаёт папку `prisma/migrations` (её нужно закоммитить), применяет миграцию и генерирует Prisma Client.

### 6. Тестовые данные

```bash
npm run db:seed
```

Скрипт очищает таблицы приложения и создаёт: администратора `admin@example.com` / `Admin12345`, пользователей `anna@example.com` и `timur@example.com` / `User12345`, три площадки, четыре мероприятия с расписанием и записи участников.

### 7. Запуск

```bash
npm run dev      # запуск с автоперезагрузкой
npm start        # обычный запуск
```

Сайт: http://localhost:3000, проверка API: http://localhost:3000/api/health

## Переменные окружения

| Переменная | Назначение | По умолчанию |
| --- | --- | --- |
| `DATABASE_URL` | строка подключения к PostgreSQL | обязательна |
| `JWT_SECRET` | секрет подписи JWT, минимум 16 символов | обязательна |
| `JWT_EXPIRES_IN` | срок жизни токена | `1h` |
| `PORT` | порт сервера | `3000` |
| `AUTH_RATE_LIMIT_MAX` | число попыток входа/регистрации за 15 минут с одного IP | `50` |
| `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`, `SEED_USER_PASSWORD` | учётные записи для `npm run db:seed` | см. `.env.example` |

## Роли и права доступа

| Операция | guest | user | admin |
| --- | :-: | :-: | :-: |
| Регистрация, вход | да | да | да |
| Просмотр мероприятий, площадок, расписания | да | да | да |
| Профиль `GET /api/auth/me` | нет | да | да |
| Запись на мероприятие, свои записи, отмена своей записи | нет | да | да |
| Создание, изменение, удаление мероприятий | нет | нет | да |
| Создание, изменение, удаление площадок и пунктов расписания | нет | нет | да |
| Список участников мероприятия, список пользователей | нет | нет | да |
| Отмена чужой записи | нет | нет | да |

Публичная регистрация всегда создаёт роль `user`: поле `role` в запросе игнорируется. Первый администратор создаётся скриптом `npm run db:seed`. Роль пользователя при каждом запросе читается из БД, а не из токена или тела запроса.

## Формат ответов и ошибок

Успешные ответы — JSON. Списки площадок, расписания, записей и пользователей возвращаются массивом; список мероприятий — объектом `{ "data": [...], "meta": {...} }`. Удаление возвращает `200` и `{ "message": "..." }`.

Ошибки имеют единый формат:

```json
{ "error": { "status": 400, "message": "Ошибка валидации входных данных",
  "details": [ { "in": "body", "field": "title", "message": "Минимальная длина: 3 симв." } ] } }
```

| Код | Когда возвращается |
| --- | --- |
| 200, 201 | успешная операция; 201 — ресурс создан |
| 400 | ошибка валидации, некорректный JSON, нарушены правила данных (например, вместимость больше площадки) |
| 401 | нет токена, токен недействителен или просрочен, неверный email/пароль |
| 403 | недостаточно прав (например, `user` вызывает маршрут `admin`) |
| 404 | ресурс или маршрут не найден |
| 409 | конфликт: email занят, площадка занята в это время, нет свободных мест, повторная запись, у площадки есть мероприятия |
| 429 | слишком много попыток входа/регистрации |
| 500 | внутренняя ошибка сервера (подробности клиенту не раскрываются) |

Защищённые маршруты требуют заголовок `Authorization: Bearer <accessToken>`. Тело запросов — `Content-Type: application/json`. Даты передаются в формате ISO 8601 с часовым поясом, например `2026-12-20T10:00:00+05:00`.

## Документация endpoint'ов

Список: Auth (3), Venues (5), Events (5), Schedule (4), Registrations (4), Users (1), Health (1) — всего 23.

### Health

#### GET /api/health
Проверка работы сервера. Доступ: все. Параметры, заголовки, тело запроса: нет.  
Ответ `200`: `{ "status": "ok", "time": "2026-12-04T04:18:52.705Z" }`

### Auth

#### POST /api/auth/register
Регистрация пользователя (роль всегда `user`). Доступ: guest. Заголовок: `Content-Type: application/json`.

Request Body:
```json
{ "email": "aliya@example.com", "name": "Алия Нурланова", "password": "StrongPass1" }
```
Правила: `email` — корректный адрес (приводится к нижнему регистру), `name` — 2–100 символов, `password` — 8–128 символов.

Response `201`:
```json
{ "id": 4, "email": "aliya@example.com", "name": "Алия Нурланова", "role": "user", "createdAt": "2026-12-04T04:20:07.954Z" }
```
Ошибки: `400` (валидация), `409` (email занят), `429`.

#### POST /api/auth/login
Вход, выдача JWT. Доступ: guest. Заголовок: `Content-Type: application/json`.

Request Body:
```json
{ "email": "aliya@example.com", "password": "StrongPass1" }
```
Response `200`:
```json
{ "accessToken": "eyJhbGciOiJIUzI1NiIs...", "tokenType": "Bearer", "expiresIn": "1h",
  "user": { "id": 4, "email": "aliya@example.com", "name": "Алия Нурланова", "role": "user" } }
```
Ошибки: `400`, `401` (неверный email или пароль), `429`.

#### GET /api/auth/me
Профиль текущего пользователя. Доступ: user, admin. Заголовок: `Authorization: Bearer <accessToken>`.  
Response `200`: `{ "id": 4, "email": "aliya@example.com", "name": "Алия Нурланова", "role": "user", "createdAt": "..." }`  
Ошибки: `401`.

### Venues (площадки)

#### GET /api/venues
Список площадок с числом мероприятий. Доступ: все. Параметры и тело: нет.  
Response `200`:
```json
[ { "id": 1, "name": "Конференц-зал «Алатау»", "address": "пр. Назарбаева, 103, Алматы", "capacity": 120,
    "description": "Основной зал с проектором и звуковым оборудованием", "createdAt": "2026-12-04T04:20:05.651Z", "eventsCount": 2 } ]
```

#### GET /api/venues/:id
Площадка вместе со своими мероприятиями (запрос Prisma `include`). Доступ: все. Параметр: `id` — целое число.  
Response `200`:
```json
{ "id": 1, "name": "Конференц-зал «Алатау»", "address": "пр. Назарбаева, 103, Алматы", "capacity": 120, "description": "...", "createdAt": "...",
  "events": [ { "id": 1, "title": "IT-форум «Backend 2026»", "startsAt": "2026-12-11T05:00:00.000Z",
                "endsAt": "2026-12-11T12:00:00.000Z", "status": "planned", "capacity": 100 } ] }
```
Ошибки: `400` (id не число), `404`.

#### POST /api/venues
Создание площадки. Доступ: admin. Заголовки: `Authorization: Bearer <accessToken>`, `Content-Type: application/json`.

Request Body:
```json
{ "name": "Коворкинг «Лаборатория»", "address": "ул. Фурманова, 50, Алматы", "capacity": 40, "description": "Для мастер-классов" }
```
Правила: `name` 2–150, `address` 3–255, `capacity` — целое от 1, `description` — необязательно.  
Response `201`: созданная площадка (поля как в списке, без `eventsCount`). Ошибки: `400`, `401`, `403`.

#### PATCH /api/venues/:id
Частичное изменение площадки. Доступ: admin. Заголовки: как у `POST`. Параметр: `id`.  
Request Body: любое подмножество полей, например `{ "capacity": 60 }` (хотя бы одно поле).  
Response `200`: обновлённая площадка. Ошибки: `400`, `401`, `403`, `404`, `409` (вместимость меньше, чем у мероприятия на площадке).

#### DELETE /api/venues/:id
Удаление площадки. Доступ: admin. Заголовок: `Authorization: Bearer <accessToken>`. Параметр: `id`.  
Response `200`: `{ "message": "Площадка удалена" }`. Ошибки: `401`, `403`, `404`, `409` (с площадкой связаны мероприятия).

### Events (мероприятия)

#### GET /api/events
Список мероприятий с площадкой и числом записавшихся. Доступ: все.

Query-параметры (все необязательны): `page` (по умолчанию 1), `limit` (1–100, по умолчанию 10), `status` (`planned`, `cancelled`, `completed`), `venueId`, `from` и `to` (границы даты начала, ISO 8601), `search` (часть названия). Сортировка: по дате начала.

Пример: `GET /api/events?status=planned&limit=1`  
Response `200`:
```json
{ "data": [ { "id": 1, "title": "IT-форум «Backend 2026»", "description": "Доклады о разработке серверных приложений на Node.js и PostgreSQL",
    "startsAt": "2026-12-11T05:00:00.000Z", "endsAt": "2026-12-11T12:00:00.000Z", "capacity": 100, "status": "planned",
    "createdAt": "2026-12-04T04:20:05.663Z", "updatedAt": "2026-12-04T04:20:05.663Z", "venueId": 1, "createdById": 1,
    "venue": { "id": 1, "name": "Конференц-зал «Алатау»", "address": "пр. Назарбаева, 103, Алматы" }, "registrationsCount": 2 } ],
  "meta": { "page": 1, "limit": 1, "total": 3, "totalPages": 3 } }
```
Ошибки: `400` (некорректные параметры).

#### GET /api/events/:id
Мероприятие с площадкой, организатором и расписанием (запрос Prisma `include`). Доступ: все. Параметр: `id`.  
Response `200`:
```json
{ "id": 1, "title": "IT-форум «Backend 2026»", "description": "...", "startsAt": "2026-12-11T05:00:00.000Z", "endsAt": "2026-12-11T12:00:00.000Z",
  "capacity": 100, "status": "planned", "venueId": 1, "createdById": 1, "createdAt": "...", "updatedAt": "...",
  "venue": { "id": 1, "name": "Конференц-зал «Алатау»", "address": "...", "capacity": 120, "description": "...", "createdAt": "..." },
  "createdBy": { "id": 1, "name": "Администратор" },
  "scheduleItems": [ { "id": 1, "title": "Открытие форума", "speaker": "Организационный комитет",
                       "startsAt": "2026-12-11T05:00:00.000Z", "endsAt": "2026-12-11T05:30:00.000Z", "eventId": 1 } ],
  "registrationsCount": 2 }
```
Ошибки: `400`, `404`.

#### POST /api/events
Создание мероприятия (статус `planned`). Организатор (`createdById`) берётся из токена. Доступ: admin. Заголовки: `Authorization: Bearer <accessToken>`, `Content-Type: application/json`.

Request Body:
```json
{ "title": "Мастер-класс «Git и GitHub»", "description": "Практическое занятие", "startsAt": "2027-05-01T10:00:00+05:00",
  "endsAt": "2027-05-01T12:00:00+05:00", "capacity": 30, "venueId": 2 }
```
Правила: `title` 3–200, `endsAt` позже `startsAt`, `capacity` не больше вместимости площадки, площадка должна существовать и быть свободной в это время.  
Response `201`: созданное мероприятие (формат элемента списка). Ошибки: `400`, `401`, `403`, `404` (площадка не найдена), `409` (площадка занята).

#### PATCH /api/events/:id
Частичное изменение (в том числе `status`: `planned`, `cancelled`, `completed`). Доступ: admin. Заголовки: как у `POST`. Параметр: `id`.  
Request Body: например `{ "status": "cancelled" }`.  
Response `200`: обновлённое мероприятие. Ошибки: `400`, `401`, `403`, `404`, `409` (площадка занята; вместимость меньше числа записавшихся; пункты расписания выходят за новые границы).

#### DELETE /api/events/:id
Удаление мероприятия вместе с расписанием и записями. Доступ: admin. Заголовок: `Authorization: Bearer <accessToken>`.  
Response `200`: `{ "message": "Мероприятие удалено" }`. Ошибки: `401`, `403`, `404`.

### Schedule (расписание)

#### GET /api/events/:eventId/schedule
Пункты программы мероприятия по времени. Доступ: все. Параметр: `eventId`.  
Response `200`: массив `[ { "id": 1, "title": "Открытие форума", "speaker": "Организационный комитет", "startsAt": "...", "endsAt": "...", "eventId": 1 } ]`. Ошибки: `400`, `404`.

#### POST /api/events/:eventId/schedule
Добавление пункта программы. Доступ: admin. Заголовки: `Authorization: Bearer <accessToken>`, `Content-Type: application/json`.

Request Body:
```json
{ "title": "Круглый стол", "speaker": "Эксперты отрасли", "startsAt": "2026-12-11T15:00:00+05:00", "endsAt": "2026-12-11T16:00:00+05:00" }
```
Пункт должен укладываться во время мероприятия.  
Response `201`: созданный пункт. Ошибки: `400` (в том числе выход за время мероприятия), `401`, `403`, `404`.

#### PATCH /api/schedule/:id
Изменение пункта (любое подмножество полей `title`, `speaker`, `startsAt`, `endsAt`). Доступ: admin. Заголовки: как у `POST`.  
Response `200`: обновлённый пункт. Ошибки: `400`, `401`, `403`, `404`.

#### DELETE /api/schedule/:id
Удаление пункта. Доступ: admin. Заголовок: `Authorization: Bearer <accessToken>`.  
Response `200`: `{ "message": "Пункт расписания удалён" }`. Ошибки: `401`, `403`, `404`.

### Registrations (участники)

#### POST /api/events/:eventId/registrations
Запись текущего пользователя на мероприятие. Пользователь определяется по токену (`req.user.id`), тело запроса не нужно. Доступ: user, admin. Заголовок: `Authorization: Bearer <accessToken>`.  
Response `201`:
```json
{ "id": 4, "createdAt": "2026-12-04T04:20:19.146Z", "userId": 3, "eventId": 3,
  "event": { "id": 3, "title": "День открытых дверей", "startsAt": "2026-12-18T06:00:00.000Z", "endsAt": "2026-12-18T10:00:00.000Z",
             "status": "planned", "venue": { "id": 1, "name": "Конференц-зал «Алатау»", "address": "пр. Назарбаева, 103, Алматы" } } }
```
Ошибки: `401`, `404`, `409` (повторная запись, нет свободных мест, мероприятие не в статусе `planned` или уже началось).

#### GET /api/registrations/my
Записи текущего пользователя вместе с мероприятием и площадкой. Доступ: user, admin. Заголовок: `Authorization: Bearer <accessToken>`.  
Response `200`: массив объектов того же вида, что в ответе на `POST` выше. Ошибки: `401`.

#### DELETE /api/registrations/:id
Отмена записи. Доступ: владелец записи или admin. Заголовок: `Authorization: Bearer <accessToken>`. Параметр: `id`.  
Response `200`: `{ "message": "Запись отменена" }`. Ошибки: `401`, `403` (чужая запись), `404`.

#### GET /api/events/:eventId/registrations
Участники мероприятия. Доступ: admin. Заголовок: `Authorization: Bearer <accessToken>`.  
Response `200`:
```json
[ { "id": 1, "createdAt": "...", "userId": 2, "eventId": 1,
    "user": { "id": 2, "email": "anna@example.com", "name": "Анна Серикова", "role": "user", "createdAt": "..." } } ]
```
Ошибки: `401`, `403`, `404`.

### Users

#### GET /api/users
Список пользователей (без `passwordHash`). Доступ: admin. Заголовок: `Authorization: Bearer <accessToken>`.  
Response `200`:
```json
[ { "id": 1, "email": "admin@example.com", "name": "Администратор", "role": "admin", "createdAt": "...", "registrationsCount": 0 } ]
```
Ошибки: `401`, `403`.

## Тестирование

### Автотесты

```bash
npm test
```

29 интеграционных тестов (`tests/api.test.js`) запускают приложение на свободном порту и работают с БД из `.env`. Проверяются регистрация и вход, роли (401/403), CRUD мероприятий и площадок, связанные запросы, расписание, запись участников, конфликты (409), валидация (400). Созданные тестами данные удаляются по завершении.

### Ручная проверка для защиты (curl)

В Windows PowerShell используйте `curl.exe` либо Postman/Insomnia.

```bash
# 1. Вход администратора и обычного пользователя
ADMIN=$(curl -s -X POST localhost:3000/api/auth/login -H "Content-Type: application/json" \
  -d '{"email":"admin@example.com","password":"Admin12345"}' | node -pe "JSON.parse(require('fs').readFileSync(0)).accessToken")
USER=$(curl -s -X POST localhost:3000/api/auth/login -H "Content-Type: application/json" \
  -d '{"email":"anna@example.com","password":"User12345"}' | node -pe "JSON.parse(require('fs').readFileSync(0)).accessToken")

# 2. Без токена → 401
curl -i -X POST localhost:3000/api/venues -H "Content-Type: application/json" -d '{}'

# 3. Токен user на маршруте admin → 403
curl -i localhost:3000/api/users -H "Authorization: Bearer $USER"

# 4. Администратор → 200
curl -i localhost:3000/api/users -H "Authorization: Bearer $ADMIN"

# 5. Создание площадки (201), чтение, изменение, удаление
curl -s -X POST localhost:3000/api/venues -H "Authorization: Bearer $ADMIN" -H "Content-Type: application/json" \
  -d '{"name":"Новая площадка","address":"ул. Абая, 1","capacity":50}'
```

Регистрация с `"role": "admin"` в теле создаёт пользователя с ролью `user`.

## Безопасность

- Пароли хранятся только в виде хеша Argon2id; `passwordHash` не попадает в ответы (выбираются только публичные поля).
- JWT подписывается секретом из `.env` (алгоритм HS256), проверяется при каждом запросе; пользователь и роль читаются из БД.
- Владелец ресурса определяется по `req.user.id`; `userId` и `createdById` из тела запроса не используются.
- Все входные данные проходят проверку схемами zod; лишние поля отбрасываются.
- `helmet` (заголовки безопасности и CSP), ограничение числа попыток входа, единые сообщения об ошибках входа без подсказок.
- Файл `.env`, `node_modules` и секреты не публикуются (см. `.gitignore`); в репозитории хранится только `.env.example`.

## Публикация на GitHub

```bash
git init
git add .
git status          # убедитесь, что .env и node_modules в список не попали
git commit -m "Курсовая работа: REST API для системы управления мероприятиями"
git branch -M main
git remote add origin https://github.com/<логин>/event-management-api.git
git push -u origin main
```

## Примечание о Prisma

Клиент Prisma настроен без нативного движка (`engineType = "client"`) и подключается к PostgreSQL через драйвер-адаптер `@prisma/adapter-pg` (см. `src/config/prisma.js`). Для пользователя разницы нет: модели, `include`, `select` и миграции работают так же.
