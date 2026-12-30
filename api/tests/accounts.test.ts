import { call, rows, seed, serve, stop } from './helpers/fakeDb';
import { itemFor, makeSchool } from './helpers/school';

const route = (name: string) => require(`../src/routes/${name}`).default;
beforeAll(() => serve({ '/fees': route('fees'), '/expenses': route('expenses'), '/income': route('income'), '/payroll': route('payroll'), '/accounts': route('accounts') }));
afterAll(stop);

const setUp = (code: string) => {
  const school = makeSchool(code);
  const account = (accountType: string) =>
    seed('Account', { ...school.scope, accountName: accountType, accountType, openingBalance: 100, currentBalance: 100, isActive: true })[0];
  const cash = account('cash');
  const bank = account('bank');
  const balances = () => [cash, bank].map((a) => rows('Account').find((r) => r._id === a._id).currentBalance);
  const postings = () => rows('AccountTransaction').filter((t) => String(t.organizationId) === String(school.scope.organizationId));
  return { ...school, cash, bank, account, balances, postings };
};

test('fees: paid in, moved to another account, cancelled', async () => {
  const s = setUp('AF');
  const fee = s.fee('Tuition', 50);
  const paid = await call(s.admin, 'POST', '/fees', {
    studentId: String(s.student('A')._id), feeItems: [itemFor(fee)], paymentMethod: 'cash', academicYear: '2026-27', feeMonth: 'June'
  });
  expect(s.balances()).toEqual([150, 100]);
  expect(s.postings()[0]).toMatchObject({ transactionType: 'credit', referenceType: 'fee_payment', balanceBefore: 100, balanceAfter: 150 });

  const id = paid.b.data._id;
  await call(s.admin, 'PATCH', `/fees/${id}`, {
    paymentMethod: 'bank', paymentDate: '2026-06-02', reason: 'was a transfer', academicYear: '2026-27', feeMonth: 'June',
    feeItems: [{ ...itemFor(fee), amount: 70 }]
  });
  expect(s.balances()).toEqual([100, 170]);

  await call(s.admin, 'PATCH', `/fees/${id}/cancel`, { reason: 'refund' });
  expect(s.balances()).toEqual([100, 100]);
  expect(s.postings()).toHaveLength(0);
});

test('expenses: paid out, corrected, deleted', async () => {
  const s = setUp('AE');
  const { b } = await call(s.admin, 'POST', '/expenses', {
    date: '2026-12-01', category: 'Office', description: 'Printer paper', amount: 30, paymentMethod: 'cash', approvedBy: 'Head'
  });
  expect(s.balances()).toEqual([70, 100]);
  await call(s.admin, 'PUT', `/expenses/${b.data._id}`, { amount: 40 });
  expect(s.balances()).toEqual([60, 100]);
  await call(s.admin, 'DELETE', `/expenses/${b.data._id}`);
  expect(s.balances()).toEqual([100, 100]);
});

test('salaries leave the account only when marked paid', async () => {
  const s = setUp('AP');
  const [staff] = seed('Staff', { ...s.scope, name: 'T', employeeId: 'E', salary: 20, status: 'active' });
  const { b } = await call(s.admin, 'POST', '/payroll', {
    staffId: String(staff._id), month: 'June', year: 2026, paymentMethod: 'bank', status: 'pending', allowances: 0, deductions: 0
  });
  expect(s.balances()).toEqual([100, 100]);
  await call(s.admin, 'PUT', `/payroll/${b.data._id}`, { status: 'paid' });
  expect(s.balances()).toEqual([100, 80]);
  await call(s.admin, 'PUT', `/payroll/${b.data._id}`, { status: 'pending' });
  expect(s.balances()).toEqual([100, 100]);
});

test('income: default account, chosen account, delete', async () => {
  const s = setUp('AI');
  const income = { category: 'Rent', description: 'Hall rent', amount: 25, receivedFrom: 'X', paymentMethod: 'cash', date: '2026-12-01' };
  const { b } = await call(s.admin, 'POST', '/income', income);
  expect(s.balances()).toEqual([125, 100]);
  await call(s.admin, 'PUT', `/income/${b.data._id}`, { accountId: String(s.bank._id) });
  expect(s.balances()).toEqual([100, 125]);
  await call(s.admin, 'DELETE', `/income/${b.data._id}`);
  expect(s.balances()).toEqual([100, 100]);
});

test('money is never posted to another school\'s account or to a guessed one', async () => {
  const s = setUp('AX');
  const other = setUp('AY');
  const income = { category: 'Rent', description: 'Hall rent', amount: 25, receivedFrom: 'X', paymentMethod: 'cash' };
  await call(s.admin, 'POST', '/income', { ...income, accountId: String(other.cash._id) });
  expect(other.balances()).toEqual([100, 100]);

  s.account('cash'); // two cash accounts now
  expect((await call(s.admin, 'POST', '/income', income)).s).toBe(201);
  expect(s.balances()).toEqual([100, 100]);
});

test('editing a record from before balances were tracked does not move them', async () => {
  const s = setUp('AO');
  const [old] = seed('Expense', { ...s.scope, date: new Date(), category: 'c', description: 'Old expense', amount: 10, paymentMethod: 'cash', voucherNo: 'old' });
  await call(s.admin, 'PUT', `/expenses/${old._id}`, { amount: 15 });
  await call(s.admin, 'DELETE', `/expenses/${old._id}`);
  expect(s.balances()).toEqual([100, 100]);
});

test('payments made at the same moment are all counted', async () => {
  const s = setUp('AC');
  await Promise.all(Array.from({ length: 10 }, (_, i) => call(s.admin, 'POST', '/expenses', {
    date: '2026-12-01', category: 'Office', description: `Expense ${i}`, amount: 1, paymentMethod: 'cash', approvedBy: 'Head'
  })));
  expect(s.balances()).toEqual([90, 100]);
});

test('accounts: added with a branch, edited safely, deleted only when unused', async () => {
  const s = setUp('AM');
  const other = setUp('AN');
  const orgAdmin = s.user('org_admin', { branchId: undefined });
  const branchId = String(s.scope.branchId);
  const bank = { accountName: 'Main', accountType: 'bank', accountNumber: '1', openingBalance: '10' };

  expect((await call(orgAdmin, 'POST', '/accounts', bank)).s).toBe(400);
  expect((await call(orgAdmin, 'POST', '/accounts', { ...bank, branchId: String(other.scope.branchId) })).s).toBe(400);
  expect((await call(orgAdmin, 'POST', '/accounts', { ...bank, branchId, openingBalance: 'x' })).s).toBe(400);
  const { s: status, b } = await call(orgAdmin, 'POST', '/accounts', { ...bank, branchId });
  expect(status).toBe(201);
  expect(b.data).toMatchObject({ ...s.scope, branchId, organizationId: String(s.scope.organizationId), currentBalance: 10 });

  const path = `/accounts/${b.data._id}`;
  const edited = await call(s.admin, 'PUT', path, { accountName: 'New', currentBalance: 999, accountType: 'cash' });
  expect(edited.b.data).toMatchObject({ accountName: 'New', currentBalance: 10, accountType: 'bank' });
  expect((await call(s.admin, 'PUT', path, { accountNumber: ' ' })).s).toBe(400);
  expect((await call(other.admin, 'DELETE', path)).s).toBe(404);
  expect((await call(s.admin, 'DELETE', path)).s).toBe(200);
  expect(s.postings()).toHaveLength(0);

  await call(s.admin, 'POST', '/income', { category: 'Rent', description: 'Hall rent', amount: 25, receivedFrom: 'X', paymentMethod: 'cash' });
  expect((await call(s.admin, 'DELETE', `/accounts/${s.cash._id}`)).s).toBe(400);
  expect(s.balances()).toEqual([125, 100]);
});
