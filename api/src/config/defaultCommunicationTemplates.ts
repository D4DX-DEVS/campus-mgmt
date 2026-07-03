/**
 * Code-level default message templates for the standard communication
 * purposes. These are NOT seeded into the database: GET /communication/templates
 * synthesizes them per org until an admin customizes (saves) one, and deleting
 * a customized standard template falls back to these defaults again. This way
 * every org (including new ones) always has all standard templates, and copy
 * improvements here reach every org that hasn't customized that purpose.
 *
 * Bodies support {{variable}} placeholders — see utils/templateInterpolation.
 */

export interface DefaultTemplate {
  name: string;
  subject: string;
  bodyHtml: string;
  bodyText: string;
}

export const TEMPLATE_VARIABLES = [
  'studentName',
  'parentName',
  'className',
  'divisionName',
  'admissionNo',
  'orgName',
  'branchName',
  'date',
] as const;

export const DEFAULT_TEMPLATES: Record<
  'appreciation' | 'warning' | 'fee_reminder' | 'absence' | 'general',
  DefaultTemplate
> = {
  appreciation: {
    name: 'Appreciation Letter',
    subject: 'Congratulations — {{studentName}} has made us proud!',
    bodyHtml:
      '<p>Dear {{parentName}},</p>' +
      '<p>We are delighted to share that <strong>{{studentName}}</strong> of {{className}} {{divisionName}} has shown outstanding performance and dedication.</p>' +
      '<p>We congratulate {{studentName}} on this achievement and appreciate your continued support in their journey.</p>' +
      '<p>Warm regards,<br/>{{branchName}}, {{orgName}}<br/>{{date}}</p>',
    bodyText:
      'Dear {{parentName}},\n\n' +
      'We are delighted to share that {{studentName}} of {{className}} {{divisionName}} has shown outstanding performance and dedication. ' +
      'We congratulate {{studentName}} on this achievement and appreciate your continued support.\n\n' +
      'Warm regards,\n{{branchName}}, {{orgName}}\n{{date}}',
  },
  warning: {
    name: 'Warning Letter',
    subject: 'Important: Regarding {{studentName}} — {{className}} {{divisionName}}',
    bodyHtml:
      '<p>Dear {{parentName}},</p>' +
      '<p>This is to bring to your attention a concern regarding <strong>{{studentName}}</strong> of {{className}} {{divisionName}}.</p>' +
      '<p>We request you to kindly meet the class teacher / school office at the earliest to discuss this matter, so that we can work together in the best interest of {{studentName}}.</p>' +
      '<p>Regards,<br/>{{branchName}}, {{orgName}}<br/>{{date}}</p>',
    bodyText:
      'Dear {{parentName}},\n\n' +
      'This is to bring to your attention a concern regarding {{studentName}} of {{className}} {{divisionName}}. ' +
      'Kindly meet the class teacher / school office at the earliest to discuss this matter.\n\n' +
      'Regards,\n{{branchName}}, {{orgName}}\n{{date}}',
  },
  fee_reminder: {
    name: 'Fee Reminder',
    subject: 'Fee reminder for {{studentName}} ({{admissionNo}})',
    bodyHtml:
      '<p>Dear {{parentName}},</p>' +
      '<p>This is a gentle reminder that fees for <strong>{{studentName}}</strong> ({{className}} {{divisionName}}, Adm. No. {{admissionNo}}) are pending.</p>' +
      '<p>Kindly clear the dues at the earliest to avoid any inconvenience. Please ignore this message if payment has already been made.</p>' +
      '<p>Thank you,<br/>{{branchName}}, {{orgName}}<br/>{{date}}</p>',
    bodyText:
      'Dear {{parentName}},\n\n' +
      'Gentle reminder: fees for {{studentName}} ({{className}} {{divisionName}}, Adm. No. {{admissionNo}}) are pending. ' +
      'Kindly clear the dues at the earliest. Please ignore if already paid.\n\n' +
      'Thank you,\n{{branchName}}, {{orgName}}\n{{date}}',
  },
  absence: {
    name: 'Absence Notice',
    subject: '{{studentName}} was absent today — {{date}}',
    bodyHtml:
      '<p>Dear {{parentName}},</p>' +
      '<p>This is to inform you that <strong>{{studentName}}</strong> of {{className}} {{divisionName}} was absent from school on {{date}}.</p>' +
      '<p>If this absence was unplanned or you were unaware of it, please contact the school office.</p>' +
      '<p>Regards,<br/>{{branchName}}, {{orgName}}</p>',
    bodyText:
      'Dear {{parentName}},\n\n' +
      '{{studentName}} of {{className}} {{divisionName}} was absent from school on {{date}}. ' +
      'If this was unplanned, please contact the school office.\n\n' +
      'Regards,\n{{branchName}}, {{orgName}}',
  },
  general: {
    name: 'General Notice',
    subject: 'Message from {{orgName}}',
    bodyHtml:
      '<p>Dear {{parentName}},</p>' +
      '<p>This is a message from {{branchName}}, {{orgName}} regarding {{studentName}} ({{className}} {{divisionName}}).</p>' +
      '<p></p>' +
      '<p>Regards,<br/>{{branchName}}, {{orgName}}<br/>{{date}}</p>',
    bodyText:
      'Dear {{parentName}},\n\n' +
      'This is a message from {{branchName}}, {{orgName}} regarding {{studentName}} ({{className}} {{divisionName}}).\n\n' +
      'Regards,\n{{branchName}}, {{orgName}}\n{{date}}',
  },
};
