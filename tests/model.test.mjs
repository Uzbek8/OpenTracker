import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EVERY_DAY, MAX_BYTES, empty, dateKey, localDate, validDate, shiftDay, shiftMonth, monthDates,
  readBackup, backupText, isScheduled, daySummary, monthStats, saveHabit, archiveHabit, toggleMark, saveGoal,
} from '../app/model.mjs';

const march = '2024-03';
const day = '2024-03-10';
const habit = { id:'water', name:'Выпить воды', days:EVERY_DAY };
const goal = { id:'read', name:'Прочитать 10 книг', current:3, target:10, unit:'книг', deadline:'2024-05-01', nextStep:'Выбрать книгу' };

test('local dates survive leap day and daylight saving changes', () => {
  assert.equal(dateKey(new Date(2024, 2, 10, 1)), day);
  assert.equal(dateKey(localDate(day)), day);
  assert.equal(shiftDay(day, 1), '2024-03-11');
  assert.equal(shiftDay('2024-03-11', -2), '2024-03-09');
  assert.equal(shiftMonth('2024-12', 1), '2025-01');
  assert.equal(monthDates('2024-02').length, 29);
  assert.equal(validDate('2024-04-31'), false);
  assert.equal(validDate('2024-02-29'), true);
  assert.equal(validDate('2024-3-10'), false);
});
test('empty starts with no tasks or synthetic history', () => {
  const d = empty();
  assert.deepEqual(readBackup(backupText(d)), d);
  assert.deepEqual(monthStats(d, march, day), { planned:0, done:0, completeDays:0 });
});
test('weekly schedules follow local weekdays', () => {
  const d = empty();
  saveHabit(d, { ...habit, days:[1,5] }, day);
  assert.equal(isScheduled(d.habits[0],day),false);
  assert.equal(isScheduled(d.habits[0],'2024-03-11'),true);
  assert.equal(isScheduled(d.habits[0],'2024-03-15'),true);
  assert.equal(isScheduled(d.habits[0],'2024-03-16'),false);
});
test('changing schedule preserves earlier days and starts tomorrow', () => {
  const d = empty();
  saveHabit(d, habit, '2024-03-09');
  toggleMark(d, 'water', '2024-03-09', day);
  saveHabit(d, { ...habit, days:[5] }, day);
  assert.equal(isScheduled(d.habits[0],day),true);
  assert.equal(isScheduled(d.habits[0],'2024-03-11'),false);
  assert.equal(isScheduled(d.habits[0],'2024-03-15'),true);
  assert.deepEqual(monthStats(d,march,day), { planned:2, done:1, completeDays:1 });
  saveHabit(d, { ...habit, days:[0] }, day);
  assert.equal(d.habits[0].schedules.length,2);
  saveHabit(d, habit, day);
  assert.equal(d.habits[0].schedules.length,1);
});
test('archive retains earlier marks and excludes future schedule', () => {
  const d = empty();
  saveHabit(d,habit,day);
  toggleMark(d,'water',day,day);
  archiveHabit(d,'water',day);
  assert.deepEqual(d.marks[day],['water']);
  assert.equal(isScheduled(d.habits[0],day), true);
  assert.equal(isScheduled(d.habits[0],'2024-03-11'), false);
  assert.deepEqual(readBackup(backupText(d)),d);
});
test('toggle removes the last mark and rejects out-of-schedule or future dates', () => {
  const d = empty();
  saveHabit(d,habit,day);
  assert.throws(() => toggleMark(d,'water','2024-03-09',day));
  assert.throws(() => toggleMark(d,'water','2024-03-11',day));
  assert.equal(toggleMark(d,'water',day,day),true);
  assert.equal(toggleMark(d,'water',day,day),false);
  assert.deepEqual(d.marks,{});
});
test('later marked dates from imported backups stay out of current totals', () => {
  const d = empty();
  saveHabit(d, habit, day);
  toggleMark(d,'water','2024-03-12','2024-03-12');
  assert.deepEqual(daySummary(d,'2024-03-12',day),{ due:[], done:0 });
  assert.deepEqual(monthStats(d,march,day),{ planned:1, done:0, completeDays:0 });
  assert.throws(() => archiveHabit(d,'water',day));
  assert.deepEqual(d.marks['2024-03-12'],['water']);
});
test('goal creation and edit validate units, number and deadline', () => {
  const d = empty();
  saveGoal(d,goal);
  saveGoal(d,{ ...goal, current:10 });
  assert.deepEqual(d.goals,[{ ...goal,current:10 }]);
  for (const patch of [{ target:0 }, { current:-1 }, { current:NaN }, { target:Infinity }, { deadline:'2024-02-30' }]) {
    assert.throws(() => saveGoal(d,{ ...goal,...patch }));
  }
  assert.deepEqual(readBackup(backupText(d)),d);
});
test('versioned backup round trips data and rejects corrupt records', () => {
  const d = empty();
  saveHabit(d,habit,day);
  saveGoal(d,goal);
  toggleMark(d,'water',day,day);
  const backup = backupText(d);
  const restored = readBackup(backup);
  assert.deepEqual(restored,d);
  assert.notEqual(restored,d);
  for (const bad of [
    '{', 'null', '[]', ' '.repeat(MAX_BYTES + 1), '{"version":1,"habits":[],"goals":[],"marks":{"__proto__":["x"]}}',
    JSON.stringify({ ...d, version:2 }),
    JSON.stringify({ ...d, account:'unexpected' }),
    JSON.stringify({ ...d, habits:[...d.habits,...d.habits] }),
    JSON.stringify({ ...d, marks:{ [day]:['unknown'] } }),
    JSON.stringify({ ...d, marks:{ [day]:['water','water'] } }),
    JSON.stringify({ ...d, marks:{ '2024-02-30':['water'] } }),
  ]) assert.throws(() => readBackup(bad));
  assert.equal(backupText(d),backup);
});

