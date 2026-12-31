import {
  EVERY_DAY, MAX_BYTES, empty, dateKey, localDate, validDate, shiftDay, shiftMonth, monthDates,
  readBackup, backupText, daySummary, monthStats, saveHabit, archiveHabit, toggleMark, saveGoal,
} from './model.mjs';

const scopePath = new URL('./', document.baseURI).pathname;
const key = 'opentracker:v1:' + scopePath;
const themeKey = 'opentracker:theme:' + scopePath;
const darkSystem = matchMedia('(prefers-color-scheme: dark)');
const themes = new Set(['system','light','dark']);
const $ = id => document.getElementById(id);
const sections = ['today', 'calendar', 'goals', 'settings'];
const longDate = new Intl.DateTimeFormat('ru', { day:'numeric', month:'long', year:'numeric', weekday:'long' });
const shortDay = new Intl.DateTimeFormat('ru', { day:'numeric', month:'long', weekday:'long' });
const monthDate = new Intl.DateTimeFormat('ru', { month:'long', year:'numeric' });
const number = new Intl.NumberFormat('ru');
const dayNames = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
const week = [1, 2, 3, 4, 5, 6, 0];
let data = empty();
let today = dateKey();
let selected = today;
let month = today.slice(0, 7);
let route;
let editId;
let pendingImport;
let readingFile = 0;

function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}
function action(text, dataKey, value) {
  const button = el('button', text, 'secondary');
  button.type = 'button';
  button.dataset[dataKey] = value;
  return button;
}
function rawData() { return localStorage.getItem(key); }
function decoded(raw) { return raw === null ? empty() : readBackup(raw); }
function load() {
  try {
    data = decoded(rawData());
    $('storage-error').hidden = true;
  } catch {
    const message = $('storage-error');
    message.textContent = 'Не удалось прочитать локальные данные. Если у вас есть резервная копия, восстановите её в настройках.';
    message.hidden = false;
  }
}
function update(transform) {
  const write = () => {
    const next = transform(rawData());
    const snapshot = backupText(next);
    try { localStorage.setItem(key, snapshot); }
    catch { throw new Error('Не удалось записать данные. Освободите место или проверьте настройки браузера.'); }
    data = next;
    $('storage-error').hidden = true;
  };
  return navigator.locks ? navigator.locks.request(key, write) : Promise.resolve().then(write);
}
function change(fn) {
  return update(raw => {
    const next = decoded(raw);
    fn(next);
    return next;
  });
}
function notice(text = '') { $('notice').textContent = text; }
function dialogError(dialog, message = '') {
  const box = dialog.querySelector('.form-error');
  box.textContent = message;
  box.hidden = !message;
}
function emptyLine(text) { return el('p', text, 'empty'); }

function listChecks(key, container) {
  const { due } = daySummary(data, key, today);
  const marked = data.marks[key] ?? [];
  if (!due.length) {
    const label = key > today ? 'Будущая дата.' : 'На этот день нет привычек по расписанию.';
    container.replaceChildren(emptyLine(label));
    return;
  }
  container.replaceChildren(...due.map((habit, i) => {
    const row = el('label', undefined, 'check-row');
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = marked.includes(habit.id);
    input.dataset.mark = habit.id;
    input.dataset.date = key;
    const index = el('span', String(i + 1).padStart(2,'0'), 'check-index');
    index.setAttribute('aria-hidden','true');
    row.append(index, el('span', habit.name), input);
    return row;
  }));
}
function vector(line) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox','0 0 24 24');
  svg.setAttribute('aria-hidden','true');
  const path = document.createElementNS(ns,'path');
  path.setAttribute('d', line);
  svg.append(path);
  return svg;
}
function renderOverview() {
  const start = shiftDay(today, -((localDate(today).getDay() + 6) % 7));
  const dates = Array.from({ length:7 }, (_, i) => shiftDay(start, i));
  $('week-days').replaceChildren(...dates.map(date => {
    const { due, done } = daySummary(data, date, today);
    const button = action('', 'weekDate', date);
    button.className = 'week-item';
    button.setAttribute('aria-label', longDate.format(localDate(date)) + (due.length ? ', выполнено ' + done + ' из ' + due.length : ''));
    if (date === today) button.setAttribute('aria-current','date');
    button.append(el('small', dayNames[localDate(date).getDay()]), el('strong', String(Number(date.slice(-2)))));
    return button;
  }));
}
function fitSegments() {
  const track = $('today-segments');
  const count = track.childElementCount;
  if (!count || !track.clientWidth) return;
  const gap = parseFloat(getComputedStyle(track).getPropertyValue('--gap')) || 0;
  const width = (track.clientWidth - (count - 1) * gap) / count;
  track.classList.toggle('narrow', width < 28);
  track.classList.toggle('continuous', width < 4);
}
function renderToday() {
  const heading = shortDay.format(localDate(today));
  $('today-date').textContent = heading.charAt(0).toLocaleUpperCase('ru') + heading.slice(1);
  $('today-year').textContent = today.slice(0, 4);
  const { due, done } = daySummary(data, today, today);
  const label = due.length ? 'Выполнено ' + done + ' из ' + due.length : 'На сегодня ничего не запланировано.';
  $('today-progress-region').setAttribute('aria-label', label);
  const score = $('today-score');
  score.hidden = due.length === 0;
  score.classList.toggle('compact', due.length > 9);
  $('score-done').textContent = done;
  $('score-total').textContent = due.length;
  $('today-progress').textContent = due.length ? 'Выполнено' : label;
  const segments = $('today-segments');
  segments.style.setProperty('--columns', due.length || 1);
  segments.style.setProperty('--fraction', (due.length ? done / due.length * 100 : 0) + '%');
  const marks = new Set(data.marks[today] ?? []);
  const parts = [...segments.children];
  if (parts.length !== due.length || due.some((habit, i) => parts[i].dataset.habit !== habit.id)) {
    segments.replaceChildren(...due.map((habit, i) => {
      const part = el('span', undefined, 'segment');
      part.dataset.habit = habit.id;
      part.append(vector('m5 12 4 4 10-10'), el('span', String(i + 1).padStart(2,'0')));
      if (marks.has(habit.id)) part.classList.add('done');
      return part;
    }));
  } else {
    for (const part of parts) part.classList.toggle('done', marks.has(part.dataset.habit));
  }
  fitSegments();
  renderOverview();
  listChecks(today, $('today-list'));
  $('habit-manager').hidden = data.habits.length === 0;
  $('habit-list').replaceChildren(...data.habits.map(habit => {
    const line = el('div', undefined, 'manage-row');
    const info = el('div');
    info.append(el('strong', habit.name));
    const days = habit.schedules.at(-1).days;
    const schedule = days.length === 7 ? 'Каждый день' : week.filter(d => days.includes(d)).map(d => dayNames[d]).join(', ');
    const status = habit.archivedFrom ? 'В архиве' : schedule + (habit.schedules.at(-1).from > today ? ' · с ' + longDate.format(localDate(habit.schedules.at(-1).from)) : '');
    info.append(el('p', status, 'muted'));
    line.append(info);
    if (!habit.archivedFrom) {
      const buttons = el('div', undefined, 'actions');
      const edit = action('Изменить', 'editHabit', habit.id);
      const archive = action('В архив', 'archiveHabit', habit.id);
      edit.setAttribute('aria-label', 'Изменить привычку: ' + habit.name);
      archive.setAttribute('aria-label', 'В архив: ' + habit.name);
      buttons.append(edit, archive);
      line.append(buttons);
    }
    return line;
  }));
}
function renderCalendar() {
  $('month-title').textContent = monthDate.format(localDate(month + '-01'));
  $('prev-month').disabled = month <= '1900-01';
  $('next-month').disabled = month >= '9999-12';
  const days = monthDates(month);
  const offset = (localDate(days[0]).getDay() + 6) % 7;
  const cells = Array.from({ length: offset }, () => el('span'));
  for (const date of days) {
    const { due, done } = daySummary(data, date, today);
    const button = action(String(Number(date.slice(-2))), 'pickDate', date);
    button.className = 'day';
    if (done) button.dataset.done = done === due.length ? 'full' : 'partial';
    button.setAttribute('aria-label', longDate.format(localDate(date)) + (date > today
      ? ', будущая дата' : due.length ? ', выполнено ' + done + ' из ' + due.length : ', нет запланированных привычек'));
    button.setAttribute('aria-pressed', String(date === selected));
    if (date === today) button.setAttribute('aria-current', 'date');
    cells.push(button);
  }
  $('calendar-days').replaceChildren(...cells);
  $('selected-date').textContent = longDate.format(localDate(selected));
  const stats = monthStats(data, month, today);
  $('month-stats').replaceChildren(...[
    ['Отметки', stats.done + ' / ' + stats.planned],
    ['Выполнение', stats.planned ? Math.round(stats.done / stats.planned * 100) + '%' : '—'],
    ['Полностью закрытые дни', String(stats.completeDays)],
  ].map(([label, value]) => {
    const row = el('div');
    row.append(el('dt', label), el('dd', value));
    return row;
  }));
  listChecks(selected, $('calendar-list'));
}
function renderGoals() {
  const items = data.goals.map(goal => {
    const card = el('article', undefined, 'panel goal');
    const heading = el('div', undefined, 'goal-head');
    const edit = action('Изменить', 'editGoal', goal.id);
    edit.setAttribute('aria-label', 'Изменить цель: ' + goal.name);
    heading.append(el('h2', goal.name), edit);
    const progress = el('progress');
    progress.max = goal.target;
    progress.value = Math.min(goal.current, goal.target);
    progress.setAttribute('aria-label', 'Прогресс цели ' + goal.name);
    const count = number.format(goal.current) + ' / ' + number.format(goal.target) + (goal.unit ? ' ' + goal.unit : '');
    card.append(heading, el('p', count, 'goal-count'), progress);
    if (goal.deadline) card.append(el('p', 'Срок · ' + longDate.format(localDate(goal.deadline)), 'muted'));
    if (goal.nextStep) card.append(el('p', 'Следующий шаг · ' + goal.nextStep));
    if (goal.current >= goal.target) card.append(el('p', 'Цель достигнута', 'completed'));
    return card;
  });
  $('goal-list').replaceChildren(...(items.length ? items : [el('p', 'Целей пока нет.', 'panel empty')]));
}
function render() {
  const newToday = dateKey();
  if (newToday !== today && selected === today) {
    selected = newToday;
    month = selected.slice(0, 7);
  }
  today = newToday;
  if (route === 'today') renderToday();
  if (route === 'calendar') renderCalendar();
  if (route === 'goals') renderGoals();
}
function navigate(moveFocus) {
  const value = location.hash.slice(1);
  if (value === 'main' && route) return;
  route = sections.includes(value) ? value : 'today';
  for (const section of sections) $(section).hidden = section !== route;
  for (const link of document.querySelectorAll('[data-route]')) {
    if (link.dataset.route === route) link.setAttribute('aria-current','page');
    else link.removeAttribute('aria-current');
  }
  notice();
  render();
  if (moveFocus) $(route + '-title').focus();
}
function makeWeekdays() {
  $('weekday-options').replaceChildren(...week.map(day => {
    const label = el('label', undefined, 'weekday-option');
    const box = el('input');
    box.type = 'checkbox';
    box.name = 'days';
    box.value = day;
    label.append(box, el('span', dayNames[day]));
    return label;
  }));
}
function editHabit(id) {
  const habit = data.habits.find(h => h.id === id);
  if (id && (!habit || habit.archivedFrom)) return;
  editId = id || crypto.randomUUID();
  const form = $('habit-form');
  $('habit-heading').textContent = habit ? 'Изменить привычку' : 'Новая привычка';
  $('habit-name').value = habit?.name ?? '';
  $('schedule-note').hidden = !habit;
  const days = habit?.schedules.at(-1).days ?? EVERY_DAY;
  for (const box of form.querySelectorAll('[name=days]')) box.checked = days.includes(Number(box.value));
  dialogError($('habit-dialog'));
  $('habit-dialog').showModal();
}
function editGoal(id) {
  const goal = data.goals.find(g => g.id === id);
  if (id && !goal) return;
  editId = id || crypto.randomUUID();
  const form = $('goal-form');
  form.reset();
  $('goal-heading').textContent = goal ? 'Изменить цель' : 'Новая цель';
  if (goal) for (const field of ['name','target','current','unit','deadline','nextStep']) form.elements.namedItem(field).value = goal[field];
  dialogError($('goal-dialog'));
  $('goal-dialog').showModal();
}
function confirmArchive(id) {
  const habit = data.habits.find(h => h.id === id);
  if (!habit || habit.archivedFrom) return;
  editId = id;
  $('archive-name').textContent = habit.name;
  dialogError($('archive-dialog'));
  $('archive-dialog').showModal();
}
async function submit(dialog, button, write, message) {
  button.disabled = true;
  dialogError(dialog);
  try {
    await write();
    dialog.close();
    render();
    if (!document.activeElement || document.activeElement === document.body) $(route + '-title').focus();
    notice(message);
  } catch (error) {
    dialogError(dialog, error.message);
  } finally {
    button.disabled = false;
  }
}
$('habit-form').addEventListener('submit', event => {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const values = { id:editId, name:form.get('name').trim(), days:form.getAll('days').map(Number).sort() };
  void submit($('habit-dialog'), event.submitter, () => change(d => saveHabit(d, values, dateKey())), 'Привычка сохранена.');
});
$('goal-form').addEventListener('submit', event => {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const goal = {
    id: editId, name: form.get('name').trim(), unit: form.get('unit').trim(),
    target: $('goal-target').valueAsNumber, current: $('goal-current').valueAsNumber,
    deadline: form.get('deadline'), nextStep: form.get('nextStep').trim(),
  };
  void submit($('goal-dialog'), event.submitter, () => change(d => saveGoal(d, goal)), 'Цель сохранена.');
});
$('archive-confirm').addEventListener('click', event => {
  const id = editId;
  void submit($('archive-dialog'), event.currentTarget, () => change(d => archiveHabit(d, id, dateKey())), 'Привычка в архиве.');
});
$('export').addEventListener('click', () => {
  try {
    const file = new Blob([backupText(decoded(rawData()))], { type:'application/json;charset=utf-8' });
    const url = URL.createObjectURL(file);
    const link = el('a');
    link.href = url;
    link.download = 'opentracker-' + dateKey() + '.json';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    notice('Резервная копия подготовлена.');
  } catch (error) { notice(error.message); }
});
$('import').addEventListener('click', () => $('import-file').click());
$('import-file').addEventListener('change', async event => {
  const [file] = event.target.files;
  event.target.value = '';
  if (!file) return;
  const request = ++readingFile;
  pendingImport = undefined;
  try {
    if (file.size > MAX_BYTES) throw new Error('Файл превышает 2 МиБ.');
    const candidate = readBackup(await file.text());
    if (request !== readingFile) return;
    pendingImport = { candidate, before: rawData() };
    const count = Object.values(candidate.marks).reduce((sum, ids) => sum + ids.length, 0);
    $('import-summary').textContent = 'Привычек: ' + candidate.habits.length + ' · Целей: ' + candidate.goals.length + ' · Отметок: ' + count;
    dialogError($('import-dialog'));
    $('import-dialog').showModal();
  } catch (error) {
    if (request === readingFile) notice(error.message);
  }
});
$('import-confirm').addEventListener('click', event => {
  if (!pendingImport) return;
  const { candidate, before } = pendingImport;
  void submit($('import-dialog'), event.currentTarget, () => update(raw => {
    if (raw !== before) throw new Error('Данные изменились в другой вкладке. Откройте файл заново.');
    return candidate;
  }), 'Резервная копия восстановлена.');
});

document.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  if (button.hasAttribute('data-close')) button.closest('dialog').close();
  if (button.hasAttribute('data-edit-habit')) editHabit(button.dataset.editHabit);
  if (button.hasAttribute('data-edit-goal')) editGoal(button.dataset.editGoal);
  if (button.hasAttribute('data-archive-habit')) confirmArchive(button.dataset.archiveHabit);
  if (button.hasAttribute('data-week-date')) {
    selected = button.dataset.weekDate;
    month = selected.slice(0,7);
    location.hash = 'calendar';
  }
  if (button.hasAttribute('data-pick-date')) {
    selected = button.dataset.pickDate;
    renderCalendar();
    document.querySelector('[data-pick-date="' + selected + '"]').focus();
  }
});
document.addEventListener('change', async event => {
  const field = event.target;
  if (!field.hasAttribute('data-mark')) return;
  const { mark, date } = field.dataset;
  const point = dateKey();
  const rollover = route === 'today' && date !== point;
  field.disabled = true;
  try {
    let result;
    await change(d => { result = toggleMark(d, mark, rollover ? point : date, point); });
    notice(result ? 'Отметка сохранена.' : 'Отметка снята.');
  } catch (error) { notice(error.message); }
  render();
  document.querySelector('[data-mark="' + mark + '"]')?.focus();
});
for (const [id, direction] of [['prev-month', -1], ['next-month', 1]]) {
  $(id).addEventListener('click', () => {
    month = shiftMonth(month, direction);
    selected = month === today.slice(0, 7) ? today : month + '-01';
    renderCalendar();
  });
}
window.addEventListener('hashchange', () => navigate(true));
window.addEventListener('storage', event => {
  if (event.key === key || event.key === null) { load(); render(); }
  if (event.key === themeKey || event.key === null) restoreTheme();
});
window.addEventListener('pageshow', () => { load(); render(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) { load(); render(); } });
setInterval(() => { if (today !== dateKey()) render(); }, 30_000);
function applyTheme(mode) {
  const dark = mode === 'dark' || (mode === 'system' && darkSystem.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name=theme-color]').content = dark ? '#17171A' : '#F6F4EE';
  $('theme').value = mode;
}
function restoreTheme() {
  let mode;
  try { mode = localStorage.getItem(themeKey); } catch {}
  applyTheme(themes.has(mode) ? mode : 'system');
}
$('theme').addEventListener('change', event => {
  const mode = event.target.value;
  applyTheme(mode);
  try { localStorage.setItem(themeKey, mode); }
  catch { notice('Браузер не сохранил выбор темы.'); }
});
darkSystem.addEventListener('change', () => { if ($('theme').value === 'system') applyTheme('system'); });
restoreTheme();
new ResizeObserver(fitSegments).observe($('today-segments'));
makeWeekdays();
load();
navigate(false);

const offline = $('offline-status');
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').then(() => navigator.serviceWorker.ready).then(() => {
    offline.textContent = 'Офлайн-версия готова на этом устройстве.';
  }).catch(() => {
    offline.textContent = 'Офлайн-версию подготовить не удалось. Откройте приложение через HTTPS или localhost.';
  });
} else {
  offline.textContent = 'Этот браузер не поддерживает офлайн-режим здесь.';
}

