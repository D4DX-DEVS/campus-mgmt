import { call, rows, serve, stop } from './helpers/fakeDb';
import { makeSchool } from './helpers/school';
import { buildOrderDraft } from '../src/routes/payments';

const route = (name: string) => require(`../src/routes/${name}`).default;
const school = makeSchool('TRN');
const { admin } = school;

beforeAll(() => serve({
  '/fees': route('fees'), '/reports': route('reports'), '/parent': route('parentPortal'),
  '/student': route('studentPortal'), '/students': route('students'), '/public': route('publicPayments')
}));
afterAll(stop);

school.fee('Tuition', 1000);
const bus = school.fee('Bus', 100, { feeTypeName: 'Transport Fee' });
const near = school.fee('Near', 200, { feeTypeName: 'Transport Fee', transportDistanceGroup: 'group1' });
const far = school.fee('Far', 400, { feeTypeName: 'Transport Fee', transportDistanceGroup: 'group2' });
school.fee('Old bus', 50, { feeTypeName: 'Transport Fee', academicYear: '2025-26', frequency: 'yearly' });

const dob = { dateOfBirth: new Date('2015-05-05') };
const own = school.student('Own', { transport: 'own', ...dob });
const none = school.student('None', { transport: 'none', transportDistanceGroup: 'group1', ...dob });
const noGroup = school.student('NoGroup', { transport: 'school', ...dob });
const farAway = school.student('FarAway', { transport: 'school', transportDistanceGroup: 'group2', ...dob });

rows('Organization')[0].paymentGateway = {
  provider: 'razorpay', enabled: true, publicPaymentsEnabled: true, keyId: 'rzp_test_x', keySecret: 'x'
};

const cases: [string, any, string[]][] = [
  ['own transport', own, ['Tuition']],
  ['no transport, with a leftover group', none, ['Tuition']],
  ['school transport without a group', noGroup, ['Bus', 'Tuition']],
  ['school transport in group 2', farAway, ['Bus', 'Far', 'Tuition']]
];

test.each(cases)('%s is billed the same everywhere', async (_name, student, expected) => {
  const titles = (fees: any[]) => fees.map((f) => f.title).sort();

  const due = await call(admin, 'GET', '/fees/monthly-due-students?feeMonth=June&limit=100');
  expect(titles(due.b.data.pending.find((s: any) => s.studentName === student.name).unpaidFees)).toEqual(expected);

  const parent = school.user('parent', { linkedStudentIds: [student._id] });
  expect(titles((await call(parent, 'GET', `/parent/child/${student._id}/fees`)).b.data.feeStructures)).toEqual(expected);

  const pupil = school.user('student', { studentId: student._id });
  expect(titles((await call(pupil, 'GET', '/student/my-fees')).b.data.feeStructures)).toEqual(expected);

  const found = await call(null, 'POST', '/public/resolve-student', { orgCode: 'TRN', admissionNo: student.admissionNo, dateOfBirth: '2015-05-05' });
  expect(titles(found.b.data.unpaidFees)).toEqual(expected);

  const report = await call(admin, 'GET', '/reports/fee-dues?limit=1000');
  const reported = JSON.stringify(report.b.data);
  expect(report.s).toBe(200);
  for (const fee of [bus, near, far]) {
    expect(reported.includes(`${student._id}-${fee._id}`)).toBe(expected.includes(fee.title));
  }
});

test('online payment refuses a transport fee the student does not owe', async () => {
  const draft = (student: any, fee: any) => buildOrderDraft({ student, feeStructureIds: [String(fee._id)], feeMonth: 'June' }) as any;
  expect((await draft(own, bus)).error).toMatch(/does not apply/);
  expect((await draft(farAway, near)).error).toMatch(/does not apply/);
  expect((await draft(farAway, far)).error).toBeUndefined();
});

test('previous-year dues use the transport the student had that year', async () => {
  const history = (transport: string) => [{ transport, effectiveFrom: new Date('2024-04-01'), effectiveTo: new Date('2026-05-31') }];
  const stopped = school.student('Stopped', { transport: 'own', transportHistory: history('school') });
  const started = school.student('Started', { transport: 'school', transportHistory: history('own') });
  const { students } = (await call(admin, 'GET', '/fees/previous-year-due-students?limit=100')).b.data;
  const owes = (student: any) => students.some((s: any) => s.studentName === student.name);
  expect([owes(stopped), owes(started), owes(own), owes(noGroup)]).toEqual([true, false, false, true]);
});

test('the distance group is saved with its history, and bad values are refused', async () => {
  const save = (body: any) => call(admin, 'PUT', `/students/${noGroup._id}`, body);
  expect((await save({ transportDistanceGroup: 'group9' })).s).toBe(400);
  expect((await save({ transportDistanceGroup: 'group1' })).s).toBe(200);
  const saved = rows('Student').find((s) => String(s._id) === String(noGroup._id));
  expect(saved.transportDistanceGroup).toBe('group1');
  expect(saved.transportHistory).toHaveLength(1);
});
