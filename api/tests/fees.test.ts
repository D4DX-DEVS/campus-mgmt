import { call, rows, seed, serve, stop } from './helpers/fakeDb';
import { itemFor, makeSchool } from './helpers/school';

const route = (name: string) => require(`../src/routes/${name}`).default;
const school = makeSchool('FEE');
const { admin } = school;

beforeAll(() => serve({
  '/fees': route('fees'), '/reports': route('reports'), '/parent': route('parentPortal'), '/fee-structures': route('feeStructures')
}));
afterAll(stop);

const tuition = school.fee('Tuition', 1000);
const books = school.fee('Books', 300, { frequency: 'yearly' });
const admission = school.fee('Admission', 5000, { frequency: 'one_time' });

const pay = (student: any, fees: any[], more: any = {}) => call(admin, 'POST', '/fees', {
  studentId: String(student._id), feeItems: fees.map(itemFor), paymentMethod: 'cash', academicYear: '2026-27', feeMonth: 'June', ...more
});
const paidIds = async (student: any, feeMonth: string, academicYear = '2026-27') =>
  (await call(admin, 'GET', `/fees/paid-fee-structures?studentId=${student._id}&academicYear=${academicYear}&feeMonth=${feeMonth}`)).b.data;
const pending = async (student: any, feeMonth: string) =>
  (await call(admin, 'GET', `/fees/monthly-due-students?feeMonth=${feeMonth}&limit=100`)).b.data.pending
    .find((s: any) => s.studentName === student.name);
const previousDues = async (student: any) =>
  (await call(admin, 'GET', '/fees/previous-year-due-students?limit=100')).b.data.students
    .find((s: any) => s.studentName === student.name);

test('a payment for several months charges yearly and one-time fees once', async () => {
  const student = school.student('Months');
  const months = ['June', 'July', 'August'];
  const res = await pay(student, [tuition, books, admission], { feeMonths: months });
  expect(res.s).toBe(201);
  expect(res.b.data.totalAmount).toBe(3 * 1000 + 300 + 5000);

  const receipt = await call(admin, 'GET', `/fees/${res.b.data._id}/receipt-data`);
  expect(receipt.b.data.subtotalAmount).toBe(8300);

  const edited = await call(admin, 'PATCH', `/fees/${res.b.data._id}`, {
    paymentMethod: 'bank', paymentDate: '2026-06-05', reason: 'paid by bank', academicYear: '2026-27', feeMonth: 'June',
    feeItems: [tuition, books, admission].map(itemFor)
  });
  expect(edited.s).toBe(200);
  expect(edited.b.data.totalAmount).toBe(8300);
});

test('the client cannot decide how often a fee repeats', async () => {
  const student = school.student('Tamper');
  const res = await call(admin, 'POST', '/fees', {
    studentId: String(student._id), paymentMethod: 'cash', academicYear: '2026-27', feeMonths: ['June', 'July'],
    feeItems: [{ ...itemFor(tuition), frequency: 'one_time' }]
  });
  expect(res.b.data.totalAmount).toBe(2000);
});

test('a yearly fee stays paid all year, a monthly fee only for its month', async () => {
  const student = school.student('Yearly');
  await pay(student, [tuition, books]);
  expect(await paidIds(student, 'June')).toEqual(expect.arrayContaining([String(tuition._id), String(books._id)]));
  expect(await paidIds(student, 'July')).toEqual([String(books._id)]);
  expect((await pay(student, [books], { feeMonth: 'July' })).s).toBe(409);
  expect((await pay(student, [tuition], { feeMonth: 'July' })).s).toBe(201);
  // Due again next year
  expect(await paidIds(student, 'July', '2027-28')).toEqual([]);
});

test('a one-time fee is settled by a payment for an earlier year', async () => {
  const student = school.student('Once');
  const lastYears = school.fee('Admission', 4500, { frequency: 'one_time', academicYear: '2025-26' });
  seed('FeePayment', {
    ...school.scope, studentId: student._id, status: 'paid', academicYear: '2025-26', feeMonth: 'April',
    paymentDate: new Date('2025-04-03'), totalAmount: 4500, feeItems: [itemFor(lastYears)]
  });
  expect((await pay(student, [admission])).s).toBe(409);
  expect((await pending(student, 'June')).unpaidFees.map((f: any) => f.title).sort()).toEqual(['Books', 'Tuition']);
});

test('bulk collection refuses a one-time fee that is already paid', async () => {
  const student = school.student('Bulk');
  await pay(student, [admission]);
  const res = await call(admin, 'POST', '/fees/bulk', {
    payments: [{ studentId: String(student._id), feeItems: [itemFor(admission)] }],
    paymentMethod: 'cash', academicYear: '2026-27', feeMonth: 'August'
  });
  expect(res.s).toBe(409);
});

test('cancelling a payment makes the one-time fee due again', async () => {
  const student = school.student('Cancel');
  const { b } = await pay(student, [admission]);
  await call(admin, 'PATCH', `/fees/${b.data._id}/cancel`, { reason: 'mistake' });
  expect(await paidIds(student, 'June')).toEqual([]);
});

test('parents see what is due this month, with yearly fees not repeated', async () => {
  const student = school.student('Portal');
  const parent = school.user('parent', { linkedStudentIds: [student._id] });
  const summary = async () => (await call(parent, 'GET', `/parent/child/${student._id}/fees`)).b.data.summary;
  expect(await summary()).toMatchObject({ totalDue: 1000, balance: 6300 });
  await pay(student, [books, admission]);
  expect(await summary()).toMatchObject({ totalDue: 1000, balance: 1000 });
});

test('frequency can be saved on a fee structure, and bad values are refused', async () => {
  const [type] = seed('FeeTypeConfig', { ...school.scope, name: 'Exam (Term)', isCommon: true, isActive: true });
  const body = { title: 'Exam (2026)', feeTypeId: String(type._id), feeTypeName: 'Exam', amount: 50, academicYear: '2099-00' };
  const created = await call(admin, 'POST', '/fee-structures', { ...body, frequency: 'yearly' });
  expect(created.b.data.frequency).toBe('yearly');
  expect((await call(admin, 'POST', '/fee-structures', { ...body, frequency: 'weekly' })).s).toBe(400);
  const found = await call(admin, 'GET', `/fee-structures?search=${encodeURIComponent('Exam (2026)')}`);
  expect(found.b.data).toHaveLength(1);
});

describe('previous-year dues', () => {
  const lastTuition = school.fee('Tuition last year', 800, { academicYear: '2025', isCommon: false, classId: school.class4._id });
  const lastBooks = school.fee('Books last year', 200, { academicYear: '2025-26', frequency: 'yearly' });
  const promoted = {
    promotionHistory: [{ fromClassId: school.class4._id, fromClass: '4', toClass: '5', toAcademicYear: '2026-27', status: 'promoted' }]
  };
  const paidLastYear = (student: any, fee: any, feeMonths: string[]) => seed('FeePayment', {
    ...school.scope, studentId: student._id, status: 'paid', academicYear: '2025-26', feeMonth: feeMonths[0], feeMonths,
    paymentDate: new Date('2025-05-03'), totalAmount: 1, feeItems: [itemFor(fee)]
  });

  test('count every unpaid month of the class the student was in', async () => {
    const student = school.student('Ten months', promoted);
    paidLastYear(student, lastTuition, ['April', 'May']);
    const due = await previousDues(student);
    const fee = (title: string) => due.unpaidFees.find((f: any) => f.title === title);
    expect(fee('Tuition last year')).toMatchObject({ discountedAmount: 8000 });
    expect(fee('Tuition last year').unpaidMonths).toHaveLength(10);
    expect(fee('Books last year')).toMatchObject({ discountedAmount: 200 });
    expect(due.unpaidFees.map((f: any) => f.title)).not.toContain('Tuition');
  });

  test('leave out students who joined after that year', async () => {
    const student = school.student('Newcomer', { dateOfAdmission: new Date('2026-06-01') });
    expect(await previousDues(student)).toBeUndefined();
  });

  test('clear once everything is paid', async () => {
    const student = school.student('Clear', promoted);
    paidLastYear(student, lastTuition, ['April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December', 'January', 'February', 'March']);
    paidLastYear(student, lastBooks, ['April']);
    const due = await previousDues(student);
    expect(due.unpaidFees.map((f: any) => f.title)).toEqual(['Admission']);
  });
});

test('this month\'s dues ignore last year\'s fee structures', async () => {
  const student = school.student('ThisYear');
  const titles = (await pending(student, 'June')).unpaidFees.map((f: any) => f.title).sort();
  expect(titles).toEqual(['Admission', 'Books', 'Tuition']);
  expect(rows('FeeStructure').length).toBeGreaterThan(3);
});
