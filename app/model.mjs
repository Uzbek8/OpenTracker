export const VERSION = 1;
export const MAX_BYTES = 2 * 1024 * 1024;
export const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];
const ID = /^[a-z0-9][a-z0-9-]{0,63}$/;
const MONTH = /^(\d{4})-(0[1-9]|1[0-2])$/;

export function empty() {
  return { version: VERSION, habits: [], goals: [], marks: {} };
}
export function dateKey(date = new Date()) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((n, i) => String(n).padStart(i === 0 ? 4 : 2, '0')).join('-');
}
export function localDate(key) {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year, month - 1, day, 12);
}
export function validDate(key) {
  return typeof key === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(key)
    && key >= '1900-01-01' && dateKey(localDate(key)) === key;
}
export function shiftDay(key, amount) {
  const date = localDate(key);
  date.setDate(date.getDate() + amount);
  return dateKey(date);
}
export function shiftMonth(month, amount) {
  const date = localDate(month + '-01');
  date.setMonth(date.getMonth() + amount);
  return dateKey(date).slice(0, 7);
}
export function monthDates(month) {
  if (!MONTH.test(month) || !validDate(month + '-01')) return [];
  const days = [];
  for (let key = month + '-01'; key.startsWith(month + '-'); key = shiftDay(key, 1)) days.push(key);
  return days;
}

function fail(message) { throw new Error(message); }
function object(value) {
  return value !== null && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype;
}
function fields(value, names) {
  return object(value) && Object.keys(value).length === names.length
    && names.every(key => Object.hasOwn(value, key));
}
function name(value, max, optional = false) {
  return typeof value === 'string' && value === value.trim() && value.length <= max
    && (optional || value.length > 0) && !/[\u0000-\u001f\u007f]/.test(value);
}
function weekdays(days) {
  return Array.isArray(days) && days.length > 0 && days.length <= 7
    && days.every((d, i) => Number.isInteger(d) && d >= 0 && d <= 6 && (i === 0 || d > days[i - 1]));
}
function validHabit(habit) {
  if (!fields(habit, ['id', 'name', 'schedules', 'archivedFrom']) || typeof habit.id !== 'string'
      || !ID.test(habit.id) || !name(habit.name, 100) || !Array.isArray(habit.schedules)
      || habit.schedules.length < 1 || habit.schedules.length > 2000) return false;
  if (!habit.schedules.every((s, i) => fields(s, ['from', 'days']) && validDate(s.from)
      && weekdays(s.days) && (i === 0 || s.from > habit.schedules[i - 1].from))) return false;
  return habit.archivedFrom === null || (validDate(habit.archivedFrom)
    && habit.archivedFrom > habit.schedules[0].from && habit.archivedFrom >= habit.schedules.at(-1).from);
}
export function validGoal(goal) {
  return fields(goal, ['id', 'name', 'target', 'current', 'unit', 'deadline', 'nextStep'])
    && typeof goal.id === 'string' && ID.test(goal.id) && name(goal.name, 100)
    && Number.isFinite(goal.target) && goal.target > 0 && goal.target <= 1e9
    && Number.isFinite(goal.current) && goal.current >= 0 && goal.current <= 1e9
    && name(goal.unit, 30, true) && (goal.deadline === '' || validDate(goal.deadline))
    && name(goal.nextStep, 240, true);
}
function unique(items) { return new Set(items).size === items.length; }

export function readBackup(text) {
  if (typeof text !== 'string' || new TextEncoder().encode(text).byteLength > MAX_BYTES)
    fail('Файл превышает 2 МиБ.');
  let data;
  try { data = JSON.parse(text); } catch { fail('Файл не содержит корректный JSON.'); }
  if (!fields(data, ['version', 'habits', 'goals', 'marks']) || data.version !== VERSION)
    fail('Формат или версия резервной копии не поддерживается.');
  if (!Array.isArray(data.habits) || data.habits.length > 500 || !data.habits.every(validHabit)
    || !unique(data.habits.map(h => h.id))) fail('Некорректные привычки или расписания.');
  if (!Array.isArray(data.goals) || data.goals.length > 500 || !data.goals.every(validGoal)
    || !unique(data.goals.map(g => g.id))) fail('Некорректные цели.');
  if (!object(data.marks)) fail('Некорректная история.');
  const habits = new Map(data.habits.map(h => [h.id, h]));
  for (const [key, ids] of Object.entries(data.marks)) {
    if (!validDate(key) || !Array.isArray(ids) || ids.length === 0 || ids.length > habits.size
      || !unique(ids) || !ids.every(id => habits.has(id) && isScheduled(habits.get(id), key)))
      fail('История содержит недействительную отметку.');
  }
  return data;
}
export function backupText(data) {
  let text = JSON.stringify(data, null, 2) + '\n';
  if (new TextEncoder().encode(text).byteLength > MAX_BYTES) text = JSON.stringify(data);
  if (new TextEncoder().encode(text).byteLength > MAX_BYTES) fail('История превысила лимит резервной копии.');
  return text;
}
export function isScheduled(habit, key) {
  if (habit.archivedFrom && key >= habit.archivedFrom) return false;
  const schedule = habit.schedules.findLast(s => s.from <= key);
  return !!schedule && schedule.days.includes(localDate(key).getDay());
}
export function daySummary(data, key, today) {
  if (key > today) return { due: [], done: 0 };
  const due = data.habits.filter(h => isScheduled(h, key));
  const done = data.marks[key]?.length ?? 0;
  return { due, done };
}
export function monthStats(data, month, today) {
  let planned = 0, done = 0, completeDays = 0;
  for (const key of monthDates(month)) {
    const day = daySummary(data, key, today);
    planned += day.due.length;
    done += day.done;
    if (day.due.length && day.due.length === day.done) completeDays++;
  }
  return { planned, done, completeDays };
}
export function saveHabit(data, values, today) {
  const { id, name: title, days } = values;
  if (typeof id !== 'string' || !ID.test(id) || !name(title, 100) || !weekdays(days) || !validDate(today))
    fail('Укажите название и хотя бы один день недели.');
  const habit = data.habits.find(h => h.id === id);
  if (!habit) {
    if (data.habits.length >= 500) fail('Достигнут лимит привычек.');
    data.habits.push({ id, name: title, schedules: [{ from: today, days }], archivedFrom: null });
    return;
  }
  if (habit.archivedFrom) fail('Привычка уже архивирована.');
  const from = shiftDay(today, 1);
  // Retain future versions when a backup came from a different local date.
  const at = habit.schedules.findIndex(s => s.from >= from);
  const previous = habit.schedules.findLast(s => s.from < from);
  if (!previous) fail('Дата устройства раньше создания привычки.');
  const current = habit.schedules[at]?.from === from ? habit.schedules[at] : null;
  if (String(previous.days) === String(days)) {
    if (current) {
      if (Object.keys(data.marks).some(key => key >= from && data.marks[key].includes(id)))
        fail('В истории есть отметки на более позднюю дату.');
      habit.schedules.splice(at, 1);
    }
  } else if (!current || String(current.days) !== String(days)) {
    if (Object.keys(data.marks).some(key => key >= from && data.marks[key].includes(id)))
      fail('В истории есть отметки на более позднюю дату.');
    if (!current && habit.schedules.length >= 2000) fail('Достигнут лимит изменений расписания.');
    habit.schedules.splice(at < 0 ? habit.schedules.length : at, current ? 1 : 0, { from, days });
  }
  habit.name = title;
}
export function archiveHabit(data, id, today) {
  const habit = data.habits.find(h => h.id === id);
  if (!habit || habit.archivedFrom) fail('Активная привычка не найдена.');
  const from = shiftDay(today, 1);
  if (!validDate(today) || from <= habit.schedules[0].from
    || Object.keys(data.marks).some(key => key >= from && data.marks[key].includes(id)))
    fail('Проверьте дату устройства. В истории есть более поздние записи.');
  habit.schedules = habit.schedules.filter(s => s.from < from);
  habit.archivedFrom = from;
}
export function toggleMark(data, id, key, today) {
  const habit = data.habits.find(h => h.id === id);
  if (!validDate(key) || key > today || !habit || !isScheduled(habit, key))
    fail('На эту дату отметка недоступна.');
  const list = data.marks[key] ?? [];
  const marked = list.includes(id);
  const next = marked ? list.filter(item => item !== id) : [...list, id];
  if (next.length) data.marks[key] = next;
  else delete data.marks[key];
  return !marked;
}
export function saveGoal(data, goal) {
  if (!validGoal(goal)) fail('Проверьте название, срок и числа. Целевое значение должно быть больше нуля.');
  const index = data.goals.findIndex(g => g.id === goal.id);
  if (index < 0 && data.goals.length >= 500) fail('Достигнут лимит целей.');
  if (index < 0) data.goals.push(goal);
  else data.goals[index] = goal;
}

