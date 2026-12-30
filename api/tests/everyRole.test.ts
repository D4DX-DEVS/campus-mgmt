import { seed, serve, call, check, stop, oid, rows } from './helpers/fakeDb';
import { makeSchool } from './helpers/school';
const route = (name: string) => require(`../src/routes/${name}`).default;
let S: ReturnType<typeof makeSchool>;
beforeAll(async () => {
  await serve({
    '/students': route('students'), '/classes': route('classes'), '/staff': route('staff'), '/users': route('users'),
    '/years': route('academicYears'), '/leave': route('leaveRequests'), '/staff-leave': route('staffLeaveRequests'),
    '/allocations': route('teacherAllocations'), '/branches': route('branches'), '/auth': route('auth')
  });
  S = makeSchool('ROLE');
});
afterAll(stop);

test('symbols in a search box are ordinary text', async () => {
  S.student('Ann (Jr)');
  S.student('Bob');
  const x = await call(S.admin, 'GET', '/students?search=' + encodeURIComponent('(Jr'));
  check('finds the bracket', x.s === 200 && JSON.stringify(x.b).includes('Ann (Jr)') && !JSON.stringify(x.b).includes('Bob'), x);
});

test('a module gives read access to the lists its screens need, and nothing more', async () => {
  const accountant = S.user('accountant', { permissions: [{ module: 'fees', actions: ['create', 'read'] }, { module: 'payroll', actions: ['read'] }] });
  for (const p of ['/students', '/classes', '/years', '/staff']) {
    const x = await call(accountant, 'GET', p);
    check('can list ' + p, x.s === 200, x);
  }
  check('cannot delete a student', (await call(accountant, 'DELETE', '/students/' + oid())).s === 403);
  check('cannot add a class', (await call(accountant, 'POST', '/classes', { name: '9' })).s === 403);
  const cook = S.user('staff');
  check('no module, no list', (await call(cook, 'GET', '/students')).s === 403);
  const empty = S.user('staff', { permissions: [{ module: 'fees', actions: [] }] });
  check('module without actions, no list', (await call(empty, 'GET', '/students')).s === 403);
});

test('a student login is tied to one student, who sees only their own leave', async () => {
  const mine = S.student('Mine'), other = S.student('Other');
  const base = { email: 'kid@example.com', mobile: '9000000001', pin: '1234', name: 'Kid', branchId: String(S.scope.branchId) };
  const role = seed('Role', { ...S.scope, name: 'Student', key: 'student', baseRole: 'student', permissions: [], status: 'active', isActive: true })[0];
  const boss = S.user('org_admin');
  check('needs an admission number', (await call(boss, 'POST', '/users', { ...base, roleId: String(role._id) })).s === 400);
  check('unknown number refused', (await call(boss, 'POST', '/users', { ...base, roleId: String(role._id), admissionNos: ['Nobody'] })).s === 400);
  const made = await call(boss, 'POST', '/users', { ...base, roleId: String(role._id), admissionNos: ['Mine'] });
  check('created', made.s === 201, made);
  check('linked', String(rows('User').find((u) => u.email === base.email)?.studentId) === String(mine._id));

  const kid = S.user('student', { studentId: mine._id });
  for (const s of [mine, other]) seed('LeaveRequest', { ...S.scope, studentId: s._id, studentName: s.name, classId: S.class5._id, className: '5', fromDate: new Date(), toDate: new Date(), reason: 'x', status: 'pending', createdAt: new Date() });
  const x = await call(kid, 'GET', '/leave?studentId=' + other._id);
  check('own only', x.s === 200 && JSON.stringify(x.b).includes('Mine') && !JSON.stringify(x.b).includes('Other'), x);
  const b = await call(kid, 'GET', '/branches/' + S.scope.branchId);
  check('own school', b.s === 200, b);
  check('not another school', (await call(kid, 'GET', '/branches/' + makeSchool('ELSE').scope.branchId)).s === 403);
});

test('allocations and leave saved under the staff record reach that teacher', async () => {
  const teacher = S.user('teacher', { email: 'teach@example.com' });
  const [staff, colleague] = seed('Staff', { ...S.scope, name: 'T', email: 'teach@example.com', status: 'active' }, { ...S.scope, name: 'C', email: 'c@example.com', status: 'active' });
  for (const s of [staff, colleague]) {
    seed('TeacherAllocation', { ...S.scope, teacherId: s._id, teacherName: s.name, classId: S.class5._id, className: '5', isActive: true, status: 'active' });
    seed('StaffLeaveRequest', { ...S.scope, userId: s._id, userName: s.name, leaveType: 'sick', fromDate: new Date(), toDate: new Date(), reason: 'x', status: 'pending', createdAt: new Date() });
  }
  for (const p of ['/allocations/my', '/staff-leave']) {
    const x = await call(teacher, 'GET', p);
    const text = JSON.stringify(x.b);
    check(p, x.s === 200 && text.includes(String(staff._id)) && !text.includes(String(colleague._id)), x);
  }
});

test('an academic year in use cannot be deleted', async () => {
  const year = (name: string) => rows('AcademicYear').find((y) => y.name === name && String(y.branchId) === String(S.scope.branchId));
  check('in use', (await call(S.admin, 'DELETE', '/years/' + year('2026-27')._id)).s === 400);
  check('unused', (await call(S.admin, 'DELETE', '/years/' + year('2025-26')._id)).s === 200);
  check('gone', !year('2025-26') && !!year('2026-27'));
});
