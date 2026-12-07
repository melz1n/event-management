const TZ = 'Asia/Almaty';
const STATUS = { planned: 'Запланировано', cancelled: 'Отменено', completed: 'Завершено' };
const $ = (selector, root = document) => root.querySelector(selector);

class Raw { constructor(s) { this.s = s; } }
const raw = (s) => new Raw(s);
const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (v) => (v instanceof Raw ? v.s : Array.isArray(v) ? v.map(fmt).join('') : v === false || v == null ? '' : esc(v));
const html = (strings, ...vals) => new Raw(strings.reduce((out, s, i) => out + s + (i < vals.length ? fmt(vals[i]) : ''), ''));
const render = (el, tpl) => { el.innerHTML = tpl.s; };

const dtf = (opts) => new Intl.DateTimeFormat('ru-RU', { timeZone: TZ, ...opts });
const timeFmt = dtf({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const time = (iso) => timeFmt.format(new Date(iso));
const range = (a, b) => `${time(a)}–${time(b)}`;
const dayKey = (iso) => new Intl.DateTimeFormat('sv-SE', { timeZone: TZ }).format(new Date(iso));
const longDate = (iso) => dtf({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(iso));
const shortDate = (iso) => dtf({ day: 'numeric', month: 'long' }).format(new Date(iso));
function toLocalInput(iso) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('sv-SE', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(new Date(iso)).map((p) => [p.type, p.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}
const fromLocalInput = (value) => (value ? new Date(`${value}:00+05:00`).toISOString() : '');

const state = {
  token: sessionStorage.getItem('token'),
  user: JSON.parse(sessionStorage.getItem('user') || 'null'),
  view: 'events',
  filters: { page: 1, search: '', status: '' },
  myRegs: [], venues: [], event: null, form: null,
};
const isAdmin = () => state.user?.role === 'admin';

const logs = [];
function addLog(method, path, status) {
  logs.unshift({ t: new Date().toLocaleTimeString('ru-RU'), method, path, status });
  logs.length = Math.min(logs.length, 40);
  $('#logCount').textContent = logs.length;
  render($('#logList'), html`${logs.map((l) => html`<li><span>${l.t}</span><b>${l.method}</b><span>${l.path}</span><span class="s${String(l.status)[0]}">${l.status}</span></li>`)}`);
}
let toastTimer;
function toast(message) {
  const el = $('#toast');
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 3200);
}

class ApiFail extends Error {
  constructor(status, error) {
    super(error?.message || 'Ошибка запроса');
    this.status = status;
    this.details = error?.details;
  }
}
async function api(method, path, body) {
  let res;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: { ...(body && { 'Content-Type': 'application/json' }), ...(state.token && { Authorization: `Bearer ${state.token}` }) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiFail(0, { message: 'Нет связи с сервером' });
  }
  const data = await res.json().catch(() => null);
  addLog(method, `/api${path}`, res.status);
  if (!res.ok) {
    if (res.status === 401 && state.token) logout(true);
    throw new ApiFail(res.status, data?.error);
  }
  return data;
}

function setSession(token, user) {
  state.token = token;
  state.user = user;
  if (token) { sessionStorage.setItem('token', token); sessionStorage.setItem('user', JSON.stringify(user)); }
  else sessionStorage.clear();
}
function logout(expired = false) {
  setSession(null, null);
  state.myRegs = [];
  if (['my', 'users'].includes(state.view)) state.view = 'events';
  $('#dlg').open && $('#dlg').close();
  renderChrome();
  showView();
  if (expired) toast('Сессия истекла. Войдите снова');
}
async function loadMyRegs() {
  try { state.myRegs = state.user ? await api('GET', '/registrations/my') : []; } catch { state.myRegs = []; }
}

// ---------- шапка ----------
function renderChrome() {
  const items = [['events', 'Мероприятия'], ['venues', 'Площадки']];
  if (state.user) items.push(['my', 'Мои записи']);
  if (isAdmin()) items.push(['users', 'Пользователи']);
  render($('#nav'), html`${items.map(([id, label]) => html`<button data-act="nav" data-id="${id}" ${state.view === id ? raw('aria-current="page"') : ''}>${label}</button>`)}`);
  render($('#account'), state.user
    ? html`<span>${state.user.name}</span><span class="badge ${state.user.role}">${state.user.role}</span><button class="ghost small" data-act="logout">Выйти</button>`
    : html`<button class="ghost small" data-act="login">Войти</button>`);
}

function openDialog(tpl) {
  const dlg = $('#dlg');
  render(dlg, tpl);
  if (!dlg.open) dlg.showModal();
}
function fieldInput(f, v) {
  const common = raw(`id="f_${f.name}" name="${f.name}"${f.autocomplete ? ` autocomplete="${f.autocomplete}"` : ''}`);
  if (f.type === 'textarea') return html`<textarea ${common}>${v ?? ''}</textarea>`;
  if (f.type === 'select') {
    return html`<select ${common}>${f.options.map(([val, label]) => html`<option value="${val}" ${String(v) === String(val) ? raw('selected') : ''}>${label}</option>`)}</select>`;
  }
  const type = f.type === 'datetime' ? 'datetime-local' : f.type;
  return html`<input type="${type}" ${common} value="${f.type === 'datetime' && v ? toLocalInput(v) : (v ?? '')}">`;
}
function openForm({ title, fields, values = {}, submit = 'Сохранить', onSubmit, head, foot }) {
  state.form = { fields, onSubmit };
  openDialog(html`
    <div class="dlg-head"><h2>${title}</h2><button type="button" class="ghost small" data-act="close">Закрыть</button></div>
    ${head}
    <form id="dlgForm" novalidate>
      <div id="formErrors"></div>
      ${fields.map((f) => html`<div class="field"><label for="f_${f.name}">${f.label}</label>${fieldInput(f, values[f.name])}</div>`)}
      <div class="dlg-foot"><button>${submit}</button></div>
    </form>
    ${foot}`);
  $('#dlg input, #dlg select, #dlg textarea')?.focus();
}
function readForm(form, fields) {
  const payload = {};
  for (const f of fields) {
    const v = form.elements[f.name].value;
    if (f.type === 'datetime') payload[f.name] = fromLocalInput(v);
    else if (f.type === 'number' || f.numeric) payload[f.name] = v === '' ? '' : Number(v);
    else if (f.optional && v.trim() === '') payload[f.name] = null;
    else payload[f.name] = f.type === 'password' ? v : v.trim();
  }
  return payload;
}
function showFormErrors(err, fields) {
  const label = (name) => fields.find((f) => f.name === name)?.label ?? name;
  render($('#formErrors'), html`<div class="errors" role="alert">${err.message}${err.details && html`<ul>${err.details.map((d) => html`<li>${label(d.field)}: ${d.message}</li>`)}</ul>`}</div>`);
}

const venueFields = [
  { name: 'name', label: 'Название', type: 'text' },
  { name: 'address', label: 'Адрес', type: 'text' },
  { name: 'capacity', label: 'Вместимость', type: 'number' },
  { name: 'description', label: 'Описание (необязательно)', type: 'textarea', optional: true },
];
const eventFields = (venues, withStatus) => [
  { name: 'title', label: 'Название', type: 'text' },
  { name: 'description', label: 'Описание (необязательно)', type: 'textarea', optional: true },
  { name: 'startsAt', label: 'Начало (время Алматы)', type: 'datetime' },
  { name: 'endsAt', label: 'Окончание (время Алматы)', type: 'datetime' },
  { name: 'capacity', label: 'Количество мест', type: 'number' },
  { name: 'venueId', label: 'Площадка', type: 'select', numeric: true, options: venues.map((v) => [v.id, `${v.name} (до ${v.capacity} мест)`]) },
  ...(withStatus ? [{ name: 'status', label: 'Статус', type: 'select', options: Object.entries(STATUS) }] : []),
];
const itemFields = [
  { name: 'title', label: 'Название пункта', type: 'text' },
  { name: 'speaker', label: 'Докладчик (необязательно)', type: 'text', optional: true },
  { name: 'startsAt', label: 'Начало (время Алматы)', type: 'datetime' },
  { name: 'endsAt', label: 'Окончание (время Алматы)', type: 'datetime' },
];

function openAuth(mode = 'login') {
  const tabs = html`<div class="tabs">
    <button type="button" data-act="authTab" data-id="login" aria-pressed="${mode === 'login'}">Вход</button>
    <button type="button" data-act="authTab" data-id="register" aria-pressed="${mode === 'register'}">Регистрация</button></div>`;
  const creds = { email: '', password: '' };
  const doLogin = async (payload) => {
    const res = await api('POST', '/auth/login', { email: payload.email, password: payload.password });
    setSession(res.accessToken, res.user);
    await loadMyRegs();
    $('#dlg').close();
    renderChrome();
    showView();
    toast(`Добро пожаловать, ${res.user.name}`);
  };
  if (mode === 'login') {
    openForm({
      title: 'Вход', head: tabs, submit: 'Войти', values: creds, onSubmit: doLogin,
      fields: [{ name: 'email', label: 'Email', type: 'email', autocomplete: 'username' }, { name: 'password', label: 'Пароль', type: 'password', autocomplete: 'current-password' }],
      foot: html`<p class="hint"></p>`,
    });
  } else {
    openForm({
      title: 'Регистрация', head: tabs, submit: 'Зарегистрироваться',
      fields: [
        { name: 'name', label: 'Имя', type: 'text', autocomplete: 'name' },
        { name: 'email', label: 'Email', type: 'email', autocomplete: 'username' },
        { name: 'password', label: 'Пароль (не менее 8 символов)', type: 'password', autocomplete: 'new-password' },
      ],
      onSubmit: async (payload) => { await api('POST', '/auth/register', payload); await doLogin(payload); },
    });
  }
}

async function eventsView(el) {
  const f = state.filters;
  const qs = new URLSearchParams({ page: f.page, limit: 10 });
  if (f.search) qs.set('search', f.search);
  if (f.status) qs.set('status', f.status);
  const { data, meta } = await api('GET', `/events?${qs}`);

  const groups = new Map();
  for (const e of data) {
    const key = dayKey(e.startsAt);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(e);
  }
  const statuses = [['', 'Все'], ['planned', 'Запланированные'], ['cancelled', 'Отменённые'], ['completed', 'Завершённые']];

  render(el, html`
    <h1>Мероприятия</h1>
    <form id="filters" class="toolbar">
      <div class="grow"><label for="q">Поиск по названию</label><input id="q" name="search" maxlength="100" value="${f.search}"></div>
      <div><label for="st">Статус</label><select id="st" name="status">${statuses.map(([v, l]) => html`<option value="${v}" ${f.status === v ? raw('selected') : ''}>${l}</option>`)}</select></div>
      <button>Найти</button>
      ${isAdmin() && html`<button type="button" class="ghost" data-act="newEvent">Новое мероприятие</button>`}
    </form>
    ${data.length === 0
      ? html`<div class="empty">Мероприятий не найдено. Измените условия поиска${isAdmin() ? ' или создайте новое мероприятие' : ''}.</div>`
      : [...groups.values()].map((list) => html`
        <section class="day">
          <div class="date"><b>${dtf({ day: 'numeric' }).format(new Date(list[0].startsAt))}</b><small>${shortDate(list[0].startsAt).replace(/^\d+\s*/, '')}, ${dtf({ weekday: 'long' }).format(new Date(list[0].startsAt))}</small></div>
          <div class="rows">${list.map((e) => html`
            <button class="row" data-act="openEvent" data-id="${e.id}">
              <span class="time">${range(e.startsAt, e.endsAt)}</span>
              <span><span class="title">${e.title}</span><span class="sub">${e.venue.name}, ${e.venue.address}</span></span>
              <span class="seats"><span class="badge ${e.status}">${STATUS[e.status]}</span><br>Записано ${e.registrationsCount} из ${e.capacity}</span>
            </button>`)}</div>
        </section>`)}
    ${meta.totalPages > 1 && html`<div class="pager">
      <button class="ghost small" data-act="page" data-id="${f.page - 1}" ${f.page <= 1 ? raw('disabled') : ''}>Назад</button>
      <span>Страница ${meta.page} из ${meta.totalPages}</span>
      <button class="ghost small" data-act="page" data-id="${f.page + 1}" ${f.page >= meta.totalPages ? raw('disabled') : ''}>Вперёд</button></div>`}`);
}

async function venuesView(el) {
  state.venues = await api('GET', '/venues');
  render(el, html`
    <div class="toolbar"><div class="grow"><h1>Площадки</h1></div>${isAdmin() && html`<button class="ghost" data-act="newVenue">Новая площадка</button>`}</div>
    ${state.venues.length === 0 ? html`<div class="empty">Площадок пока нет.</div>` : html`<div class="list">${state.venues.map((v) => html`
      <div>
        <div class="main"><b>${v.name}</b><br><span class="sub">${v.address}</span>${v.description && html`<br><span class="sub">${v.description}</span>`}</div>
        <span>Вместимость: ${v.capacity}</span>
        <div class="actions">
          <button class="ghost small" data-act="venueEvents" data-id="${v.id}">Мероприятия (${v.eventsCount})</button>
          ${isAdmin() && html`<button class="ghost small" data-act="editVenue" data-id="${v.id}">Изменить</button><button class="danger small" data-act="delVenue" data-id="${v.id}">Удалить</button>`}
        </div>
      </div>`)}</div>`}`);
}

async function myView(el) {
  await loadMyRegs();
  render(el, html`<h1>Мои записи</h1>${state.myRegs.length === 0
    ? html`<div class="empty">Вы пока никуда не записаны. Выберите мероприятие в разделе «Мероприятия».</div>`
    : html`<div class="list">${state.myRegs.map((r) => html`
      <div>
        <div class="main"><b>${r.event.title}</b><br><span class="sub">${shortDate(r.event.startsAt)}, ${range(r.event.startsAt, r.event.endsAt)}, ${r.event.venue.name}</span></div>
        <span class="badge ${r.event.status}">${STATUS[r.event.status]}</span>
        <div class="actions">
          <button class="ghost small" data-act="openEvent" data-id="${r.event.id}">Подробнее</button>
          <button class="danger small" data-act="cancelReg" data-id="${r.id}">Отменить запись</button>
        </div>
      </div>`)}</div>`}`);
}

async function usersView(el) {
  const users = await api('GET', '/users');
  render(el, html`<h1>Пользователи</h1><div class="table-scroll"><table>
    <thead><tr><th>Имя</th><th>Email</th><th>Роль</th><th>Записей</th></tr></thead>
    <tbody>${users.map((u) => html`<tr><td>${u.name}</td><td>${u.email}</td><td>${u.role}</td><td>${u.registrationsCount}</td></tr>`)}</tbody></table></div>`);
}

const views = { events: eventsView, venues: venuesView, my: myView, users: usersView };
async function showView() {
  const el = $('#view');
  try { await views[state.view](el); }
  catch (err) { render(el, html`<div class="errors" role="alert">${err.message}</div>`); }
}

async function openEvent(id) {
  const e = await api('GET', `/events/${id}`);
  state.event = e;
  state.form = null;
  const mine = state.myRegs.find((r) => r.event.id === e.id);
  const admin = isAdmin();
  openDialog(html`
    <div class="dlg-head"><div><h2>${e.title}</h2><span class="badge ${e.status}">${STATUS[e.status]}</span></div>
      <button type="button" class="ghost small" data-act="close">Закрыть</button></div>
    <dl>
      <dt>Дата</dt><dd>${longDate(e.startsAt)}</dd>
      <dt>Время</dt><dd>${range(e.startsAt, e.endsAt)} (Алматы)</dd>
      <dt>Площадка</dt><dd>${e.venue.name}, ${e.venue.address}</dd>
      <dt>Места</dt><dd>Записано ${e.registrationsCount} из ${e.capacity}</dd>
      <dt>Организатор</dt><dd>${e.createdBy.name}</dd>
    </dl>
    ${e.description && html`<p>${e.description}</p>`}
    <h3>Программа</h3>
    ${e.scheduleItems.length === 0 ? html`<p class="hint">Расписание пока не добавлено.</p>` : html`<ol class="timeline">${e.scheduleItems.map((it) => html`
      <li><span class="t">${range(it.startsAt, it.endsAt)}</span>
        <span>${it.title}${it.speaker && html`<br><span class="sub">${it.speaker}</span>`}</span>
        ${admin && html`<span><button class="ghost small" data-act="editItem" data-id="${it.id}">Изменить</button> <button class="danger small" data-act="delItem" data-id="${it.id}">Удалить</button></span>`}</li>`)}</ol>`}
    ${admin && html`<p><button class="ghost small" data-act="newItem" data-id="${e.id}">Добавить пункт программы</button></p>`}
    <div class="dlg-foot">
      ${!state.user
        ? html`<button data-act="login">Войдите, чтобы записаться</button>`
        : e.status !== 'planned' ? ''
        : mine ? html`<button class="danger" data-act="cancelReg" data-id="${mine.id}" data-event="${e.id}">Отменить запись</button>`
        : html`<button data-act="register" data-id="${e.id}">Записаться</button>`}
      ${admin && html`<button class="ghost" data-act="participants" data-id="${e.id}">Участники</button>
        <button class="ghost" data-act="editEvent" data-id="${e.id}">Изменить</button>
        <button class="danger" data-act="delEvent" data-id="${e.id}">Удалить</button>`}
    </div>
    <div id="participants"></div>`);
}

const refreshAfter = async (eventId) => {
  await loadMyRegs();
  if (eventId) await openEvent(eventId);
  showView();
};
const guard = (fn) => async (...args) => {
  try { await fn(...args); } catch (err) { toast(err.message); }
};

const actions = {
  close: () => $('#dlg').close(),
  nav: (view) => { state.view = view; renderChrome(); showView(); },
  login: () => openAuth('login'),
  authTab: (mode) => openAuth(mode),
  logout: () => { logout(); toast('Вы вышли из системы'); },
  page: (n) => { state.filters.page = Number(n); showView(); },
  openEvent: (id) => openEvent(id),

  register: async (id) => { await api('POST', `/events/${id}/registrations`); toast('Вы записаны на мероприятие'); await refreshAfter(id); },
  cancelReg: async (id, el) => {
    await api('DELETE', `/registrations/${id}`);
    toast('Запись отменена');
    await refreshAfter(el.dataset.event ? Number(el.dataset.event) : null);
  },
  participants: async (id) => {
    const list = await api('GET', `/events/${id}/registrations`);
    render($('#participants'), html`<h3>Участники</h3>${list.length === 0 ? html`<p class="hint">Пока никто не записался.</p>` : html`<div class="table-scroll"><table>
      <thead><tr><th>Имя</th><th>Email</th></tr></thead><tbody>${list.map((r) => html`<tr><td>${r.user.name}</td><td>${r.user.email}</td></tr>`)}</tbody></table></div>`}`);
  },

  newEvent: async () => {
    const venues = await api('GET', '/venues');
    if (venues.length === 0) return toast('Сначала создайте площадку');
    openForm({
      title: 'Новое мероприятие', fields: eventFields(venues, false), submit: 'Создать',
      onSubmit: async (p) => { const e = await api('POST', '/events', p); toast('Мероприятие создано'); await refreshAfter(e.id); },
    });
  },
  editEvent: async (id) => {
    const venues = await api('GET', '/venues');
    const fields = eventFields(venues, true);
    openForm({
      title: 'Изменение мероприятия', fields, values: state.event,
      onSubmit: async (p) => { await api('PATCH', `/events/${id}`, p); toast('Изменения сохранены'); await refreshAfter(Number(id)); },
    });
  },
  delEvent: async (id) => {
    if (!confirm('Удалить мероприятие вместе с расписанием и записями участников?')) return;
    await api('DELETE', `/events/${id}`);
    $('#dlg').close();
    toast('Мероприятие удалено');
    showView();
  },

  newItem: (eventId) => openForm({
    title: 'Новый пункт программы', fields: itemFields, submit: 'Добавить',
    onSubmit: async (p) => { await api('POST', `/events/${eventId}/schedule`, p); await openEvent(Number(eventId)); showView(); },
  }),
  editItem: (id) => openForm({
    title: 'Изменение пункта программы', fields: itemFields, values: state.event.scheduleItems.find((i) => i.id === Number(id)),
    onSubmit: async (p) => { await api('PATCH', `/schedule/${id}`, p); await openEvent(state.event.id); },
  }),
  delItem: async (id) => { await api('DELETE', `/schedule/${id}`); await openEvent(state.event.id); },

  newVenue: () => openForm({
    title: 'Новая площадка', fields: venueFields, submit: 'Создать',
    onSubmit: async (p) => { await api('POST', '/venues', p); $('#dlg').close(); toast('Площадка создана'); showView(); },
  }),
  editVenue: (id) => openForm({
    title: 'Изменение площадки', fields: venueFields, values: state.venues.find((v) => v.id === Number(id)),
    onSubmit: async (p) => { await api('PATCH', `/venues/${id}`, p); $('#dlg').close(); toast('Изменения сохранены'); showView(); },
  }),
  delVenue: async (id) => {
    if (!confirm('Удалить площадку?')) return;
    await api('DELETE', `/venues/${id}`);
    toast('Площадка удалена');
    showView();
  },
  venueEvents: async (id) => {
    const v = await api('GET', `/venues/${id}`);
    openDialog(html`
      <div class="dlg-head"><h2>${v.name}</h2><button type="button" class="ghost small" data-act="close">Закрыть</button></div>
      <p class="sub">${v.address}, вместимость ${v.capacity}</p>
      <h3>Мероприятия на площадке</h3>
      ${v.events.length === 0 ? html`<p class="hint">Мероприятий пока нет.</p>` : html`<div class="list">${v.events.map((e) => html`
        <div><div class="main"><b>${e.title}</b><br><span class="sub">${shortDate(e.startsAt)}, ${range(e.startsAt, e.endsAt)}</span></div>
        <span class="badge ${e.status}">${STATUS[e.status]}</span></div>`)}</div>`}`);
  },
};

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (el) guard(actions[el.dataset.act])(el.dataset.id, el);
});

document.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (e.target.id === 'filters') {
    state.filters = { page: 1, search: e.target.elements.search.value.trim(), status: e.target.elements.status.value };
    showView();
  } else if (e.target.id === 'dlgForm' && state.form) {
    const { fields, onSubmit } = state.form;
    try { await onSubmit(readForm(e.target, fields)); }
    catch (err) { showFormErrors(err, fields); }
  }
});

$('#dlg').addEventListener('click', (e) => { if (e.target === $('#dlg')) $('#dlg').close(); });
$('#dlg').addEventListener('close', () => { state.form = null; });

renderChrome();
if (state.token) {
  try { setSession(state.token, await api('GET', '/auth/me')); } catch { /* токен недействителен — api() выполнит выход */ }
  renderChrome();
  await loadMyRegs();
}
showView();
