import * as XLSX from 'xlsx';

// Single source of truth for the bulk-import column layout — used to build the
// downloadable template AND to map parsed spreadsheet rows back to student fields.
export interface StudentImportField {
  key: string;
  label: string;
  required: boolean;
  example: string;
  notes: string;
}

export const STUDENT_IMPORT_FIELDS: StudentImportField[] = [
  { key: 'branch', label: 'Branch', required: false, example: 'ZENITHIA', notes: 'Leave blank if you only manage one branch. Must match an existing branch name.' },
  { key: 'name', label: 'Full Name *', required: true, example: 'Hadi Ahsan KK', notes: 'Student\'s full name.' },
  { key: 'class', label: 'Class *', required: true, example: 'Class 1', notes: 'Must match an existing class name exactly (see Reference sheet).' },
  { key: 'division', label: 'Division', required: false, example: 'A', notes: 'Section / division name.' },
  { key: 'dateOfBirth', label: 'Date of Birth *', required: true, example: '2019-05-12', notes: 'Format: YYYY-MM-DD' },
  { key: 'dateOfAdmission', label: 'Date of Admission *', required: true, example: '2026-06-01', notes: 'Format: YYYY-MM-DD' },
  { key: 'fatherName', label: "Father's Name *", required: true, example: 'Abdul Hakeem KK', notes: '' },
  { key: 'fatherPhone', label: "Father's Mobile *", required: true, example: '+919876543210', notes: 'Must include country code, e.g. +919876543210' },
  { key: 'fatherJobCompany', label: "Father's Profession", required: false, example: 'Business', notes: '' },
  { key: 'fatherEmail', label: "Father's Email", required: false, example: 'father@example.com', notes: '' },
  { key: 'motherName', label: "Mother's Name", required: false, example: 'Fathima KK', notes: '' },
  { key: 'motherPhone', label: "Mother's Mobile", required: false, example: '+919876500000', notes: 'Must include country code if provided.' },
  { key: 'motherEmail', label: "Mother's Email", required: false, example: 'mother@example.com', notes: '' },
  { key: 'motherJobCompany', label: "Mother's Profession", required: false, example: 'Teacher', notes: '' },
  { key: 'gender', label: 'Gender *', required: true, example: 'Male', notes: 'Male or Female' },
  { key: 'transport', label: 'Transport', required: false, example: 'None', notes: 'None, Own, or School' },
  { key: 'address', label: 'Address *', required: true, example: 'House Name, Place, District, State, PIN', notes: 'At least 10 characters.' },
];

interface TemplateRefData {
  branches: string[];
  classes: { name: string; branch: string }[];
}

export const downloadStudentImportTemplate = ({ branches, classes }: TemplateRefData) => {
  const workbook = XLSX.utils.book_new();

  // Students sheet — header only, ready to fill in
  const headerRow = STUDENT_IMPORT_FIELDS.map(f => f.label);
  const studentsSheet = XLSX.utils.aoa_to_sheet([headerRow]);
  studentsSheet['!cols'] = STUDENT_IMPORT_FIELDS.map(f => ({ wch: Math.max(f.label.length, 18) }));
  XLSX.utils.book_append_sheet(workbook, studentsSheet, 'Students');

  // Instructions sheet
  const instructionsRows = [
    ['Column', 'Required', 'Example', 'Notes'],
    ...STUDENT_IMPORT_FIELDS.map(f => [f.label, f.required ? 'Yes' : 'No', f.example, f.notes])
  ];
  const instructionsSheet = XLSX.utils.aoa_to_sheet(instructionsRows);
  instructionsSheet['!cols'] = [{ wch: 24 }, { wch: 10 }, { wch: 30 }, { wch: 50 }];
  XLSX.utils.book_append_sheet(workbook, instructionsSheet, 'Instructions');

  // Reference sheet — existing branch/class names to copy exact spelling from
  const maxLen = Math.max(branches.length, classes.length, 1);
  const referenceRows: (string)[][] = [['Existing Branches', 'Existing Classes', 'Branch']];
  for (let i = 0; i < maxLen; i++) {
    referenceRows.push([
      branches[i] || '',
      classes[i]?.name || '',
      classes[i]?.branch || ''
    ]);
  }
  const referenceSheet = XLSX.utils.aoa_to_sheet(referenceRows);
  referenceSheet['!cols'] = [{ wch: 24 }, { wch: 24 }, { wch: 24 }];
  XLSX.utils.book_append_sheet(workbook, referenceSheet, 'Reference');

  XLSX.writeFile(workbook, 'student_import_template.xlsx');
};

// Convert a raw cell value (which may be a parsed Excel Date) into a YYYY-MM-DD string
const normalizeDateCell = (value: any): string => {
  if (value instanceof Date && !isNaN(value.getTime())) {
    const y = value.getUTCFullYear();
    const m = String(value.getUTCMonth() + 1).padStart(2, '0');
    const d = String(value.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return String(value ?? '').trim();
};

export interface ParsedStudentRow {
  __row: number;
  branch: string;
  name: string;
  class: string;
  division: string;
  dateOfBirth: string;
  dateOfAdmission: string;
  fatherName: string;
  fatherPhone: string;
  fatherJobCompany: string;
  fatherEmail: string;
  motherName: string;
  motherPhone: string;
  motherEmail: string;
  motherJobCompany: string;
  gender: string;
  transport: string;
  address: string;
}

export const parseStudentImportFile = async (file: File): Promise<ParsedStudentRow[]> => {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: true });
  const sheetName = workbook.SheetNames.includes('Students') ? 'Students' : workbook.SheetNames[0];
  const sheet = workbook.Sheets[sheetName];
  const rawRows: Record<string, any>[] = XLSX.utils.sheet_to_json(sheet, { defval: '' });

  return rawRows.map((raw, index) => {
    const row: any = { __row: index + 2 };
    for (const field of STUDENT_IMPORT_FIELDS) {
      const value = raw[field.label];
      row[field.key] = field.key === 'dateOfBirth' || field.key === 'dateOfAdmission'
        ? normalizeDateCell(value)
        : String(value ?? '').trim();
    }
    return row as ParsedStudentRow;
  }).filter(row => Object.values(row).some(v => v !== '' && v !== row.__row));
};
