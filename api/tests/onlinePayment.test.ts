import { rows, seed, serve, stop } from './helpers/fakeDb';
import { itemFor, makeSchool } from './helpers/school';
import { recordOnlineFeePayment } from '../src/utils/onlineFeeRecorder';

beforeAll(() => serve({}));
afterAll(stop);

test('an online payment is recorded even when the school has no org admin', async () => {
  const school = makeSchool('OP');
  school.user('platform_admin', { organizationId: undefined, branchId: undefined });
  const [bank] = seed('Account', { ...school.scope, accountName: 'Bank', accountType: 'bank', openingBalance: 0, currentBalance: 0, isActive: true });
  const payment = await recordOnlineFeePayment({
    ...school.scope, studentId: school.student('Payer')._id, source: 'public', gateway: 'razorpay', gatewayPaymentId: 'pay_1',
    feeItems: [itemFor(school.fee('Tuition', 1000))], subtotal: 1000, totalAmount: 1000, academicYear: '2026-27', feeMonth: 'December'
  } as any);
  expect(payment.totalAmount).toBe(1000);
  expect(rows('Account').find((a) => a._id === bank._id).currentBalance).toBe(1000);
});
