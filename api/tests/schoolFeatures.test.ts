import { seed, serve, call, check, stop, oid, rows } from './helpers/fakeDb';
import crypto from 'crypto';
Object.assign(process.env, { RAZORPAY_KEY_ID: 'k', RAZORPAY_KEY_SECRET: 's', RAZORPAY_WEBHOOK_SECRET: 'w' });
const r = (n: string) => require(`../src/routes/${n}`).default;
afterAll(stop);
test("payments, marks, attendance, timetables and record edits stay correct", async () => {
  const names = ['payments', 'fees', 'marks', 'attendance', 'hostel', 'timetables', 'divisions', 'classes', 'library', 'staff', 'admissions', 'expenses', 'reports', 'parentPortal', 'studentPortal', 'subjects', 'makerThemes', 'makerProjects', 'noticeTemplates', 'signatories', 'communication', 'lms', 'income', 'accounting'];
  const map: any = {};
  for (const n of names)
    map['/' + n] = r(n);
  await serve(map);
  const { buildOrderDraft } = require(`../src/routes/payments`);
  const A = oid(), a1 = oid(), S2 = { organizationId: A, branchId: a1 };
  let x: any;
  seed('Organization', { _id: A, name: 'A', code: 'A', status: 'active', paymentGateway: { receiptNotifyEmail: false, receiptNotifyWhatsApp: false } });
  seed('Branch', { _id: a1, name: 'A1', code: 'A1', organizationId: A, status: 'active' });
  const u = (role: string, z: any = {}) => seed('User', { role, ...S2, name: role, status: 'active', approvalStatus: 'approved', mobile: '9000000000', email: `${Math.random()}@t.co`, pin: 'xxxx', permissions: [], ...z })[0];
  const adm = u('branch_admin'), org = u('org_admin', { branchId: undefined }), plat = u('platform_admin', { organizationId: undefined, branchId: undefined });
  const tea = u('teacher', { permissions: [{ module: 'marks', actions: ['read', 'create'] }] });
  const [ay] = seed('AcademicYear', { ...S2, name: '26-27', isCurrent: true, startDate: new Date('2026-04-01'), endDate: new Date('2027-03-31') });
  const [c] = seed('Class', { ...S2, name: '5', academicYear: '26-27', status: 'active' });
  const [dA, dB] = seed('Division', { ...S2, name: 'A', classId: c._id, className: '5', capacity: 30, status: 'active' }, { ...S2, name: 'B', classId: c._id, className: '5', capacity: 30, status: 'active' });
  const st = (name: string, section: string) => seed('Student', { ...S2, name, admissionNo: name, classId: c._id, class: '5', section, status: 'active' })[0];
  const s1 = st('One', 'A'), s2 = st('Two', 'B');
  const par = u('parent', { linkedStudentIds: [s1._id, s2._id] });
  // money
  const [f1, f2] = seed('FeeStructure', { ...S2, title: 'Tuition', feeTypeName: 'Tuition', feeTypeId: oid(), amount: 1000, isCommon: true, isActive: true, academicYear: '26-27' }, { ...S2, title: 'Bus', feeTypeName: 'Bus', feeTypeId: oid(), amount: 500, isCommon: true, isActive: true, academicYear: '26-27' });
  const draft = (ids: any[], feeMonth?: string, couponCode?: string) => buildOrderDraft({ student: s1, feeStructureIds: ids.map(String), feeMonth, couponCode });
  const paid = (m: any, z: any = {}) => seed('FeePayment', { ...S2, receiptNo: 'R' + Math.random(), transactionId: 't' + Math.random(), studentId: s1._id, studentName: 'One', classId: c._id, className: '5', createdBy: adm._id, status: 'paid', academicYear: '26-27', paymentDate: new Date('2026-04-05'), totalAmount: 1000, feeItems: [{ feeStructureId: f1._id, title: 'Tuition', feeType: 'Tuition', amount: 1000 }], ...m, ...z })[0];
  paid({ feeMonth: 'April', feeMonths: ['April', 'May'] });
  x = await draft([f1._id], 'May');
  check('month inside a multi-month payment is paid', x.error, x);
  x = await draft([f1._id], 'June');
  check('next month can be paid', !x.error && x.totalAmount === 1000, x);
  x = await draft([f1._id]);
  check('month is always filled in', x.feeMonth === 'December', x);
  seed('Coupon', { organizationId: A, code: 'BUS', discountType: 'percentage', discountValue: 50, appliesTo: 'fee_types', feeTypes: ['Bus'], status: 'active', usedCount: 0, createdBy: oid() });
  x = await draft([f1._id, f2._id], 'July', 'BUS');
  check('coupon only on its fee type', x.couponDiscount === 250, x);
  const orderOf = (gid: string) => seed('PaymentOrder', { ...S2, studentId: s1._id, studentName: 'One', source: 'portal', gateway: 'razorpay', gatewayOrderId: gid, feeItems: [{ feeStructureId: f1._id, title: 'Tuition', feeType: 'Tuition', amount: 1000 }], subtotal: 1000, totalAmount: 1000, currency: 'INR', academicYear: '26-27', feeMonth: 'August', status: 'created' })[0];
  const hook = async (gid: string, pid: string) => {
    const b = { event: 'payment.captured', payload: { payment: { entity: { id: pid, order_id: gid } } } };
    return fetch(`${(globalThis as any).BASE}/payments/webhook`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-razorpay-signature': crypto.createHmac('sha256', 'w').update(JSON.stringify(b)).digest('hex') }, body: JSON.stringify(b) }).then(z => z.status);
  };
  const recs = (p: string) => rows('FeePayment').filter(f => f.transactionId === p).length;
  orderOf('o1');
  const h = await Promise.all([hook('o1', 'p1'), hook('o1', 'p1'), hook('o1', 'p1')]);
  check('one receipt from simultaneous notices', recs('p1') === 1, { h, n: recs('p1') });
  orderOf('o2');
  rows('User').forEach(z => { z.role0 = z.role; if (['org_admin', 'platform_admin'].includes(z.role))
    z.role = 'zz'; }); // no one to record it: fails
  await hook('o2', 'p2');
  const n0 = recs('p2');
  rows('User').forEach(z => { z.role = z.role0; delete z.role0; });
  await hook('o2', 'p2');
  check('failed recording is retried', n0 === 0 && recs('p2') === 1, { n0, n: recs('p2') });
  const mm = paid({ feeMonths: ['October', 'November'], feeMonth: 'October', paymentMethod: 'cash', totalAmount: 2000 });
  x = await call(adm, 'PATCH', `/fees/${mm._id}`, { paymentMethod: 'bank', paymentDate: '2026-10-05', reason: 'fix', academicYear: '26-27', feeMonth: 'October', feeItems: [{ feeStructureId: String(f1._id), title: 'Tuition', feeType: 'Tuition', amount: 1000 }] });
  check('editing a two-month payment keeps its total', x.s === 200 && rows('FeePayment').find(f => f._id === mm._id).totalAmount === 2000, x);
  // marks
  const [ex] = seed('Exam', { ...S2, name: 'Term', examType: 'term', academicYear: '26-27', status: 'ongoing' });
  const [su] = seed('Subject', { ...S2, name: 'Maths', maxMark: 50, passMark: 20, classIds: [c._id], status: 'active' });
  const sv = (who: any, e: any[], z: any = {}) => call(who, 'POST', '/marks/bulk-save', { examId: String(ex._id), classId: String(c._id), subjects: [{ subjectId: String(su._id), entries: e.map(([s, mark]) => ({ studentId: String(s._id), mark })) }], ...z });
  const marksOf = (s: any) => rows('MarkSheet').flatMap(m => m.entries).filter((e: any) => String(e.studentId) === String(s._id)).map((e: any) => e.mark);
  x = await sv(tea, [[s1, 40], [s2, 30]]);
  check('whole class marks saved', x.s === 200 && marksOf(s1).length === 1 && marksOf(s2).length === 1, x);
  x = await sv(tea, [[s1, 45]], { divisionId: String(dA._id) });
  check('one mark per student after division save', JSON.stringify(marksOf(s1)) === '[45]' && JSON.stringify(marksOf(s2)) === '[30]', [marksOf(s1), marksOf(s2)]);
  x = await sv(tea, [[s1, 70]], { divisionId: String(dA._id) });
  check('mark above maximum refused', x.s === 400 && marksOf(s1)[0] === 45, x);
  x = await call(tea, 'GET', `/marks/consolidated?examId=${ex._id}&classId=${c._id}`);
  const p1 = JSON.stringify(x.b).match(/"percentage":(\d+)/g);
  check('percentages from own subjects', JSON.stringify(p1) === '["\\"percentage\\":90","\\"percentage\\":60"]', p1);
  await sv(adm, [[s1, 45]], { divisionId: String(dA._id), isFinalized: true });
  x = await sv(tea, [[s1, 10]], { divisionId: String(dA._id) });
  check('finalized marks locked for teacher', marksOf(s1)[0] === 45, x);
  x = await sv(adm, [[s1, 46]], { divisionId: String(dA._id), isFinalized: true });
  check('admin can correct finalized', marksOf(s1)[0] === 46, x);
  // attendance
  const at = (sec: string | undefined, rec: any[]) => call(adm, 'POST', '/attendance', { classId: String(c._id), ...(sec && { section: sec }), date: '2026-12-01', academicYear: '26-27', records: rec.map(([s, status]) => ({ studentId: String(s._id), status })) });
  const stat = (s: any) => rows('Attendance').flatMap(m => m.records).filter((e: any) => String(e.studentId) === String(s._id)).map((e: any) => e.status).join();
  x = await at(undefined, [[s1, 'present'], [s2, 'present']]);
  check('class attendance saved', x.s < 300 && stat(s1) === 'present', x);
  x = await at('A', [[s1, 'absent']]);
  check('one status per student per day', stat(s1) === 'absent' && stat(s2) === 'present', [stat(s1), stat(s2)]);
  seed('Attendance', { ...S2, classId: c._id, section: '', date: new Date('2026-12-02'), records: [{ studentId: s1._id, status: 'present' }], markedBy: adm._id }, { ...S2, classId: c._id, section: 'A', date: new Date('2026-12-02'), records: [{ studentId: s1._id, status: 'present' }], markedBy: adm._id });
  x = await call(adm, 'GET', `/attendance/report/monthly?classId=${c._id}&month=12&year=2026`);
  const me = (x.b.data?.students || x.b.data?.report || x.b.data || []).find?.((z: any) => z.name === 'One' || z.studentName === 'One');
  check('old double sheets count one day', me && (me.presentCount ?? me.present ?? me.summary?.present) === 1, me || x.b);
  // timetable
  const [cfg] = seed('TimetableConfig', { ...S2, name: 'c', academicYearId: ay._id, daySchedules: [{ dayOfWeek: 1, slots: [{ slotNumber: 1, startTime: '09:00', endTime: '09:45' }] }] });
  const T = oid(), T2 = oid();
  const ent = (staffId: any) => [{ dayOfWeek: 1, slotNumber: 1, subjectId: su._id, subjectName: 'Maths', staffId, staffName: 'T' }];
  const tt = (d: any, staffId: any, status: string) => seed('Timetable', { ...S2, configId: cfg._id, classId: c._id, divisionId: d._id, academicYearId: ay._id, status, createdBy: adm._id, entries: ent(staffId) })[0];
  tt(dA, T, 'active');
  const t2 = tt(dA, T, 'draft'), t3 = tt(dB, T2, 'active');
  x = await call(adm, 'PUT', `/timetables/${t2._id}/activate`);
  check('replacement timetable activates', x.s === 200, x);
  x = await call(adm, 'PUT', `/timetables/${t3._id}`, { entries: ent(T).map(e => ({ ...e, subjectId: String(e.subjectId), staffId: String(T) })) });
  check('live timetable clash refused', x.s === 400 && /conflict/.test(x.b.message), x);
  // edits with the whole record sent back, renames, counts
  const [bk] = seed('LibraryBook', { ...S2, title: 'B', totalCopies: 5, availableCopies: 5, damagedCopies: 0, lostCopies: 0 });
  x = await call(adm, 'PUT', `/library/books/${bk._id}`, { _id: String(bk._id), createdAt: 'x', __v: 0, title: 'B', totalCopies: 8, availableCopies: 5 });
  check('book edit accepts full record, recounts', x.s === 200 && rows('LibraryBook')[0].availableCopies === 8, x);
  x = await call(adm, 'PUT', `/divisions/${dB._id}`, { _id: String(dB._id), createdAt: 'x', name: 'Blue' });
  check('division rename reaches students', x.s === 200 && rows('Student').find(z => z.name === 'Two').section === 'Blue', x);
  x = await call(adm, 'DELETE', `/classes/${c._id}`);
  check('class with students not deletable', x.s === 400 && rows('Class').length === 1, x);
  x = await call(adm, 'PUT', `/classes/${c._id}`, { _id: String(c._id), name: 'Five' });
  check('class rename reaches students', x.s === 200 && rows('Student')[0].class === 'Five', x);
  // hostel
  const [rm] = seed('HostelRoom', { ...S2, roomNumber: '1', monthlyFee: 100, status: 'active' });
  const [al] = seed('HostelAllocation', { ...S2, studentId: s1._id, studentName: 'One', roomId: rm._id, status: 'active', feeStatus: 'pending' });
  const hf = (amount: number) => call(adm, 'POST', '/hostel/fees/collect', { allocationId: String(al._id), amount, feeMonth: '2026-12' });
  x = await hf(40);
  const y = await hf(60), z = await hf(10);
  check('hostel fee in two parts', x.s < 300 && y.s < 300 && z.s === 409, [x, y, z].map(q => [q.s, q.b.message]));
  // staff login, admissions
  const [sf] = seed('Staff', { ...S2, name: 'T', employeeId: 'E1', status: 'active' });
  const su1 = u('teacher', { staffId: sf._id });
  x = await call(adm, 'DELETE', `/staff/${sf._id}`);
  check('deleted staff cannot sign in', rows('User').find(q => q._id === su1._id).status === 'inactive', x);
  const yr = new Date().getFullYear();
  seed('Admission', { ...S2, applicationNo: `ADM-${yr}-0003`, applicantName: 'x' });
  x = await call(adm, 'POST', '/admissions', { applicantName: 'New Kid' });
  check('application number never reused', x.b.data?.applicationNo === `ADM-${yr}-0004`, x);
  // reports end date, parent portal, platform admin
  seed('Expense', { ...S2, date: new Date('2026-12-31T10:00:00Z'), amount: 5, category: 'c', description: 'd', paymentMethod: 'cash', voucherNo: 'v' });
  x = await call(adm, 'GET', '/expenses?startDate=2026-12-01&endDate=2026-12-31');
  check('last day included', JSON.stringify(x.b).includes('"voucherNo":"v"'), x);
  for (const p of ['fees', 'attendance', 'marks', 'homework', 'timetable']) {
    x = await call(par, 'GET', `/parentPortal/child/${s1._id}/${p}`);
    check('parent ' + p, x.s === 200, x);
    if (p === 'fees')
      check('parent fees list paid months', JSON.stringify(x.b).includes('"May"'), x);
  }
  for (const p of ['/makerThemes', '/makerProjects', '/noticeTemplates', '/signatories', '/communication/templates', '/lms/import/available', '/lms/import/branches']) {
    x = await call(plat, 'GET', p);
    check('platform admin ' + p, x.s === 200, x);
  }
  x = await call(adm, 'GET', '/reports/transport');
  check('transport report', x.s === 200, x);
});
