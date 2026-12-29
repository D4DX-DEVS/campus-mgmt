import { readdirSync } from 'fs';
import { join } from 'path';
import { oid, seed } from './fakeDb';

const models = join(__dirname, '../../src/models');
readdirSync(models).forEach((file) => require(join(models, file)));

/** A school with one branch, an admin, a class and the 2025-26 and 2026-27 (current) academic years. */
export const makeSchool = (code: string) => {
  const organizationId = oid();
  const branchId = oid();
  const scope = { organizationId, branchId };
  seed('Organization', { _id: organizationId, name: code, code, status: 'active' });
  seed('Branch', { _id: branchId, name: code, code, organizationId, status: 'active' });
  seed('AcademicYear',
    { ...scope, name: '2025-26', isCurrent: false, startDate: new Date('2025-04-01'), endDate: new Date('2026-03-31') },
    { ...scope, name: '2026-27', isCurrent: true, startDate: new Date('2026-04-01'), endDate: new Date('2027-03-31') });
  const user = (role: string, more: any = {}) => seed('User', {
    role, ...scope, name: role, status: 'active', approvalStatus: 'approved', permissions: [],
    mobile: String(Math.random()).slice(2, 12), email: `${Math.random()}@t.co`, pin: 'xxxx', ...more
  })[0];
  const [class4, class5] = seed('Class',
    { ...scope, name: '4', academicYear: '2026-27', status: 'active' },
    { ...scope, name: '5', academicYear: '2026-27', status: 'active' });
  const student = (name: string, more: any = {}) => seed('Student', {
    ...scope, name, admissionNo: name, classId: class5._id, class: '5', section: '', status: 'active',
    dateOfAdmission: new Date('2024-04-01'), promotionHistory: [], ...more
  })[0];
  const fee = (title: string, amount: number, more: any = {}) => seed('FeeStructure', {
    ...scope, title, amount, feeTypeName: title, feeTypeId: oid(), isCommon: true, isActive: true, academicYear: '2026-27', ...more
  })[0];
  return { scope, user, admin: user('branch_admin'), class4, class5, student, fee };
};

export const itemFor = (fee: any) => ({ feeStructureId: String(fee._id), title: fee.title, feeType: fee.feeTypeName, amount: fee.amount });
