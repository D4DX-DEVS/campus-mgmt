import { Student } from '../models/Student';
import { IClass } from '../types';

/**
 * Generates the next sequential admission number for a given class and optional division.
 * Format: {ClassName(uppercase,no spaces)}{DivisionName(uppercase)}{first4DigitsOfAcademicYear}{4-digit seq}
 * e.g. GRADEA20260001
 */
export async function generateNextAdmissionNo(
  classDoc: Pick<IClass, 'name' | 'academicYear' | 'organizationId'>,
  divisionName?: string
): Promise<string> {
  const classNamePart = classDoc.name.replace(/\s+/g, '').toUpperCase();
  const divisionPart = divisionName && divisionName.trim() ? String(divisionName).trim().toUpperCase() : '';
  const yearPart = String(classDoc.academicYear).replace(/[^0-9]/g, '').substring(0, 4);
  const prefix = `${classNamePart}${divisionPart}${yearPart}`;

  const existing = await Student.find(
    { organizationId: classDoc.organizationId, admissionNo: { $regex: `^${prefix}\\d+$` } },
    { admissionNo: 1 }
  ).lean();

  let maxSeq = 0;
  for (const s of existing) {
    const numPart = s.admissionNo.slice(prefix.length);
    const num = parseInt(numPart, 10);
    if (!isNaN(num) && num > maxSeq) maxSeq = num;
  }

  return `${prefix}${String(maxSeq + 1).padStart(4, '0')}`;
}
