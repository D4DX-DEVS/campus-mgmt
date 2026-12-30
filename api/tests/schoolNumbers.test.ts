import { call, rows, seed, serve, stop } from './helpers/fakeDb';
import { makeSchool } from './helpers/school';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';

const route = (name: string) => require(`../src/routes/${name}`).default;
beforeAll(() => serve({ '/students': route('students'), '/staff': route('staff'), '/auth': route('auth'), '/transport': route('transportRoutes'), '/textbooks': route('textbooks') }));
afterAll(stop);

const a = makeSchool('NA');
const b = makeSchool('NB');

test('two schools can use the same employee ID, one school cannot use it twice', async () => {
  const staff = (phone: string) => ({ employeeId: 'E1', name: 'Asha', category: 'Teaching', designation: 'Teacher', department: 'Maths', phone, salary: 10, address: '12 School Road', dateOfJoining: '2026-01-01' });
  const first = await call(a.admin, 'POST', '/staff', staff('9000000001'));
  const other = await call(b.admin, 'POST', '/staff', staff('9000000002'));
  const again = await call(a.admin, 'POST', '/staff', staff('9000000003'));
  expect([first.s, other.s, again.s]).toEqual([201, 201, 400]);
  // Each also gets a login record, whose stand-in email must not clash
  expect(new Set(rows('User').map((u) => u.email)).size).toBe(rows('User').length);
});

test('the next admission number continues the school\'s own series', async () => {
  a.student('S', { admissionNo: '520260007' });
  const next = async (s: any) => (await call(s.admin, 'GET', `/students/next-admission-no?classId=${s.class5._id}`)).b.data.admissionNo;
  expect([await next(a), await next(b)]).toEqual(['520260008', '520260001']);
});

test.each([
  ['Student', { organizationId: 1, admissionNo: 1 }],
  ['Staff', { organizationId: 1, employeeId: 1 }],
  ['TransportRoute', { branchId: 1, routeCode: 1 }],
  ['TextBook', { branchId: 1, bookCode: 1 }]
])('%s has only the per-school unique index', (model, key) => {
  const unique = mongoose.model(model).schema.indexes().filter(([, options]: any) => options.unique);
  expect(unique.map(([fields]) => fields)).toEqual([key]);
});

test('parents of two students with the same admission number each reach their own child', async () => {
  const family = async (school: any, phone: string, pin: string) => {
    const student = school.student('Same', { admissionNo: 'SAME1', fatherPhone: phone });
    school.user('parent', { mobile: phone, pin: await bcrypt.hash(pin, 4), linkedStudentIds: [student._id] });
    return student;
  };
  const childA = await family(a, '9111111111', 'pin-a');
  const childB = await family(b, '9222222222', 'pin-b');
  const login = (pin: string) => call(null, 'POST', '/auth/parent-login', { identifier: 'SAME1', pin });
  expect((await login('pin-a')).b.data.user.linkedStudentIds).toEqual([String(childA._id)]);
  expect((await login('pin-b')).b.data.user.linkedStudentIds).toEqual([String(childB._id)]);
  expect((await login('pin-c')).s).toBe(401);
});
