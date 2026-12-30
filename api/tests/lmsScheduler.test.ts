import { oid, rows, seed } from './helpers/fakeDb';
import {
  activateScheduledAssignments, completeExpiredAssignments, isRecurrenceDue, processRecurringAssignments
} from '../src/services/lmsScheduler';

const make = (more: any) => seed('ClassContentAssignment', {
  contentType: 'lesson', contentId: oid(), classId: oid(), divisionIds: [], assignedBy: oid(), createdBy: oid(),
  organizationId: oid(), branchId: oid(), title: 'Lesson', status: 'active', scheduleType: 'immediate',
  availableFrom: new Date('2026-12-01T08:00:00Z'), ...more
})[0];
const stored = (a: any) => rows('ClassContentAssignment').find((r) => r._id === a._id);
const copiesOf = (a: any) => rows('ClassContentAssignment').filter((r) => String(r.contentId) === String(a.contentId) && r._id !== a._id);
const day = (d: string) => new Date(`2026-${d}T10:00:00`);

test('scheduled assignments open and expired ones close', async () => {
  const due = make({ status: 'scheduled' });
  const later = make({ status: 'scheduled', availableFrom: new Date('2027-01-05') });
  const expired = make({ availableUntil: new Date('2026-12-20') });
  await activateScheduledAssignments();
  await completeExpiredAssignments();
  expect([due, later, expired].map((a) => stored(a).status)).toEqual(['active', 'scheduled', 'completed']);
  expect(stored(due).isPublished).toBe(true);
});

test.each([
  // 2026-12-01 is a Tuesday
  ['daily, same day', { frequency: 'daily' }, undefined, '12-01', false],
  ['daily, next day', { frequency: 'daily' }, undefined, '12-02', true],
  ['weekly, first Monday', { frequency: 'weekly', dayOfWeek: 1 }, undefined, '12-07', true],
  ['weekly, not its day', { frequency: 'weekly', dayOfWeek: 1 }, undefined, '12-08', false],
  ['every two weeks, one week on', { frequency: 'bi_weekly', dayOfWeek: 1 }, '12-07', '12-14', false],
  ['every two weeks, two weeks on', { frequency: 'bi_weekly', dayOfWeek: 1 }, '12-07', '12-21', true],
  ['monthly on the 20th', { frequency: 'monthly', dayOfMonth: 20 }, undefined, '12-20', true],
  ['monthly, already made today', { frequency: 'monthly', dayOfMonth: 20 }, '12-20', '12-20', false]
])('%s', (_name, recurringConfig, last, today, expected) => {
  const assignment = { recurringConfig, availableFrom: day('12-01'), lastRecurredAt: last && day(last as string) };
  expect(isRecurrenceDue(assignment, day(today as string))).toBe(expected);
});

test('the 31st falls on the last day of a shorter month', () => {
  const assignment = { recurringConfig: { frequency: 'monthly', dayOfMonth: 31 }, availableFrom: day('01-31') };
  expect(isRecurrenceDue(assignment, day('02-28'))).toBe(true);
});

test('a recurring assignment is copied once, however many servers run, and without an end date', async () => {
  const daily = make({
    scheduleType: 'recurring', recurringConfig: { frequency: 'daily' },
    dueDate: new Date('2026-12-03T08:00:00Z'), availableUntil: new Date('2026-12-04T08:00:00Z'), status: 'completed'
  });
  const now = new Date('2026-12-10T08:00:00Z');
  await Promise.all([1, 2, 3].map(() => processRecurringAssignments(now)));
  await processRecurringAssignments(new Date(now.getTime() + 3600e3));
  const copies = copiesOf(daily);
  expect(copies).toHaveLength(1);
  expect(copies[0]).toMatchObject({
    status: 'active', scheduleType: 'immediate',
    dueDate: new Date('2026-12-12T08:00:00Z'), availableUntil: new Date('2026-12-13T08:00:00Z')
  });
});

test('recurring stops after its end date, when cancelled, or when completed by hand', async () => {
  const recurring = { scheduleType: 'recurring', recurringConfig: { frequency: 'daily' } };
  const ended = make({ ...recurring, recurringConfig: { frequency: 'daily', endDate: new Date('2026-12-05') } });
  const cancelled = make({ ...recurring, status: 'cancelled' });
  const completed = make({ ...recurring, status: 'completed' });
  await processRecurringAssignments(new Date('2026-12-10T08:00:00Z'));
  expect([ended, cancelled, completed].map((a) => copiesOf(a).length)).toEqual([0, 0, 0]);
});
