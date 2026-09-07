import api from '@/lib/api';

// ─── Admissions / Enquiry ────────────────────────────────────────────────────
export interface Admission {
  _id: string;
  applicationNo?: string;
  applicantName: string;
  dateOfBirth?: string;
  gender?: 'male' | 'female' | 'other';
  classApplyingFor?: string;
  academicYear?: string;
  parentName?: string;
  parentMobile?: string;
  parentEmail?: string;
  address?: string;
  previousSchool?: string;
  source: 'walk_in' | 'website' | 'referral' | 'phone' | 'social' | 'other';
  status: 'enquiry' | 'application' | 'interview' | 'offered' | 'admitted' | 'rejected' | 'withdrawn';
  enquiryDate?: string;
  followUpDate?: string;
  assignedTo?: string;
  notes?: string;
  convertedStudentId?: string;
  createdAt?: string;
}

export const admissionsService = {
  getAll: (params?: any) => api.get('/admissions', { params }).then((r) => r.data),
  get: (id: string) => api.get(`/admissions/${id}`).then((r) => r.data),
  create: (data: Partial<Admission>) => api.post('/admissions', data).then((r) => r.data),
  update: (id: string, data: Partial<Admission>) => api.put(`/admissions/${id}`, data).then((r) => r.data),
  convert: (id: string, data?: { studentId?: string }) => api.post(`/admissions/${id}/convert`, data || {}).then((r) => r.data),
  remove: (id: string) => api.delete(`/admissions/${id}`).then((r) => r.data),
};

// ─── Academic Calendar ───────────────────────────────────────────────────────
export interface CalendarEvent {
  _id: string;
  title: string;
  description?: string;
  type: 'holiday' | 'event' | 'exam' | 'meeting' | 'activity' | 'other';
  startDate: string;
  endDate?: string;
  allDay?: boolean;
  audience: 'all' | 'staff' | 'students' | 'parents';
  location?: string;
  color?: string;
  isHoliday?: boolean;
  createdBy?: string;
  createdAt?: string;
  updatedAt?: string;
}

export const calendarService = {
  getAll: (params?: any) => api.get('/calendar', { params }).then((r) => r.data),
  create: (data: Partial<CalendarEvent>) => api.post('/calendar', data).then((r) => r.data),
  update: (id: string, data: Partial<CalendarEvent>) => api.put(`/calendar/${id}`, data).then((r) => r.data),
  remove: (id: string) => api.delete(`/calendar/${id}`).then((r) => r.data),
};

// ─── Hostel ──────────────────────────────────────────────────────────────────
export interface HostelRoom {
  _id: string;
  roomNumber: string;
  block?: string;
  floor?: string;
  type: 'boys' | 'girls' | 'staff';
  capacity: number;
  occupied: number;
  monthlyFee?: number;
  status: 'active' | 'inactive';
  notes?: string;
}
export interface HostelAllocation {
  _id: string;
  studentId: string;
  studentName: string;
  roomId: string;
  roomNumber: string;
  bedId?: string | null;
  bedNumber?: string | null;
  allocatedDate?: string;
  vacatedDate?: string;
  status: 'active' | 'vacated';
  feeStatus: 'pending' | 'paid' | 'partial';
  notes?: string;
}

export interface HostelBed {
  _id: string;
  roomId: string;
  bedNumber: string;
  status: 'available' | 'occupied' | 'maintenance';
  notes?: string;
}

export interface HostelBedView {
  _id: string;
  bedNumber: string;
  status: 'available' | 'occupied' | 'maintenance';
  notes?: string;
  studentId?: string | null;
  studentName?: string | null;
  allocationId?: string | null;
  feeStatus?: string | null;
}

export interface HostelRoomView {
  _id: string;
  roomNumber: string;
  block?: string;
  floor?: string;
  type: 'boys' | 'girls' | 'staff';
  capacity: number;
  monthlyFee?: number;
  status: 'active' | 'inactive';
  occupied: number;
  available: number;
  beds: HostelBedView[];
}

export interface HostelOverview {
  summary: {
    totalRooms: number;
    totalBeds: number;
    occupiedBeds: number;
    availableBeds: number;
    maintenanceBeds: number;
    occupancyRate: number;
    activeAllocations: number;
    feePending: number;
  };
  rooms: HostelRoomView[];
}

export interface HostelFeeRow {
  allocationId: string;
  studentId: string;
  studentName: string;
  roomNumber: string;
  bedNumber?: string | null;
  monthlyFee: number;
  paidAmount: number;
  paid?: boolean;
  receipts: Array<{ receiptNo: string; amount: number; paymentDate: string; feeMonth?: string }>;
}

export interface StudentHostelInfo {
  isHosteler: boolean;
  allocation?: {
    _id: string;
    roomNumber: string;
    bedNumber?: string | null;
    block?: string | null;
    floor?: string | null;
    type?: string | null;
    monthlyFee: number;
    allocatedDate?: string;
    feeStatus: string;
  };
  payments?: Array<{ receiptNo: string; totalAmount: number; paymentDate: string; feeMonth?: string; paymentMethod?: string }>;
}

export const hostelService = {
  getRooms: (params?: any) => api.get('/hostel/rooms', { params }).then((r) => r.data),
  createRoom: (data: Partial<HostelRoom>) => api.post('/hostel/rooms', data).then((r) => r.data),
  updateRoom: (id: string, data: Partial<HostelRoom>) => api.put(`/hostel/rooms/${id}`, data).then((r) => r.data),
  removeRoom: (id: string) => api.delete(`/hostel/rooms/${id}`).then((r) => r.data),
  getAllocations: (params?: any) => api.get('/hostel/allocations', { params }).then((r) => r.data),
  createAllocation: (data: any) => api.post('/hostel/allocations', data).then((r) => r.data),
  updateAllocation: (id: string, data: any) => api.put(`/hostel/allocations/${id}`, data).then((r) => r.data),
  removeAllocation: (id: string) => api.delete(`/hostel/allocations/${id}`).then((r) => r.data),
  getBeds: (params?: { roomId?: string; status?: string }) => api.get('/hostel/beds', { params }).then((r) => r.data),
  updateBed: (id: string, data: Partial<HostelBed>) => api.put(`/hostel/beds/${id}`, data).then((r) => r.data),
  getOverview: (params?: { type?: string }) => api.get('/hostel/overview', { params }).then((r) => r.data),
  getFees: (params?: { feeMonth?: string }) => api.get('/hostel/fees', { params }).then((r) => r.data),
  collectFee: (data: { allocationId: string; amount: number; feeMonth: string; paymentMethod?: string; paymentDate?: string; remarks?: string }) =>
    api.post('/hostel/fees/collect', data).then((r) => r.data),
  getStudentHostelInfo: (studentId: string) => api.get(`/hostel/students/${studentId}`).then((r) => r.data),
};

// ─── Health ──────────────────────────────────────────────────────────────────
export interface HealthRecord {
  _id: string;
  studentId: string;
  studentName: string;
  className?: string;
  bloodGroup?: string;
  height?: number;
  weight?: number;
  allergies?: string;
  medicalConditions?: string;
  medications?: string;
  emergencyContact?: string;
  emergencyPhone?: string;
  doctorName?: string;
  doctorPhone?: string;
  lastCheckupDate?: string;
  notes?: string;
}
export interface HealthIncident {
  _id: string;
  studentId: string;
  studentName: string;
  date?: string;
  type: 'illness' | 'injury' | 'checkup' | 'vaccination' | 'other';
  description: string;
  treatment?: string;
  actionTaken?: string;
  recordedBy?: string;
}

export const healthService = {
  getRecords: (params?: any) => api.get('/health/records', { params }).then((r) => r.data),
  saveRecord: (data: any) => api.post('/health/records', data).then((r) => r.data),
  updateRecord: (id: string, data: any) => api.put(`/health/records/${id}`, data).then((r) => r.data),
  removeRecord: (id: string) => api.delete(`/health/records/${id}`).then((r) => r.data),
  getIncidents: (params?: any) => api.get('/health/incidents', { params }).then((r) => r.data),
  createIncident: (data: any) => api.post('/health/incidents', data).then((r) => r.data),
  removeIncident: (id: string) => api.delete(`/health/incidents/${id}`).then((r) => r.data),
};

// ─── Inventory / Assets ──────────────────────────────────────────────────────
export interface InventoryItem {
  _id: string;
  name: string;
  code?: string;
  category?: string;
  quantity: number;
  unit?: string;
  location?: string;
  condition: 'new' | 'good' | 'fair' | 'damaged';
  status: 'in_stock' | 'in_use' | 'maintenance' | 'disposed';
  purchaseDate?: string;
  purchasePrice?: number;
  supplier?: string;
  assignedTo?: string;
  notes?: string;
}

export const inventoryService = {
  getAll: (params?: any) => api.get('/inventory', { params }).then((r) => r.data),
  create: (data: Partial<InventoryItem>) => api.post('/inventory', data).then((r) => r.data),
  update: (id: string, data: Partial<InventoryItem>) => api.put(`/inventory/${id}`, data).then((r) => r.data),
  remove: (id: string) => api.delete(`/inventory/${id}`).then((r) => r.data),
};

// ─── Discipline ──────────────────────────────────────────────────────────────
export interface DisciplineRecord {
  _id: string;
  studentId: string;
  studentName: string;
  className?: string;
  date?: string;
  type: 'incident' | 'warning' | 'suspension' | 'detention' | 'merit' | 'award';
  severity: 'low' | 'medium' | 'high';
  title: string;
  description?: string;
  actionTaken?: string;
  points: number;
  reportedBy?: string;
  status: 'open' | 'resolved';
  resolvedDate?: string;
  notes?: string;
}

export const disciplineService = {
  getAll: (params?: any) => api.get('/discipline', { params }).then((r) => r.data),
  create: (data: any) => api.post('/discipline', data).then((r) => r.data),
  update: (id: string, data: any) => api.put(`/discipline/${id}`, data).then((r) => r.data),
  remove: (id: string) => api.delete(`/discipline/${id}`).then((r) => r.data),
};

// ─── Communication ───────────────────────────────────────────────────────────
export interface MessageLog {
  _id: string;
  channel: 'email' | 'whatsapp' | 'sms';
  to: string;
  recipientName?: string;
  subject?: string;
  body: string;
  status: 'queued' | 'sent' | 'failed';
  error?: string;
  templateKey?: string;
  studentId?: string;
  sentByName?: string;
  createdAt?: string;
}

export type TemplatePurpose = 'appreciation' | 'warning' | 'fee_reminder' | 'absence' | 'general' | 'custom';

export interface CommunicationTemplate {
  _id: string | null;
  purpose: TemplatePurpose;
  name: string;
  subject: string;
  bodyHtml: string;
  bodyText: string;
  isDefault: boolean;
}

export interface CommunicationSettings {
  scope: 'org' | 'branch';
  whatsapp: {
    provider: string;
    enabled: boolean;
    hasApiSecret: boolean;
    deviceSessionId: string;
    deviceName: string;
    connectedPhone: string;
    connectionStatus: 'disconnected' | 'pending' | 'connected';
  };
  email: {
    enabled: boolean;
    smtpHost: string;
    smtpPort: number;
    smtpSecure: boolean;
    smtpUser: string;
    hasSmtpPass: boolean;
    fromName: string;
    fromAddress: string;
  };
  platformEmailAvailable: boolean;
}

export interface SendMessagePayload {
  templateId?: string;
  purpose?: TemplatePurpose;
  subject?: string;
  bodyHtml?: string;
  bodyText?: string;
  channels: { email: boolean; whatsapp: boolean };
  recipients: {
    scope: 'student' | 'class' | 'division' | 'branch';
    studentIds?: string[];
    classId?: string;
    divisionId?: string;
    branchId?: string;
  };
  variableOverrides?: Record<string, string>;
}

export const communicationService = {
  getConfig: () => api.get('/communication/config').then((r) => r.data),
  getLog: (params?: any) => api.get('/communication/log', { params }).then((r) => r.data),
  sendEmail: (data: { to: string; recipientName?: string; subject: string; body: string }) =>
    api.post('/communication/email', data).then((r) => r.data),
  sendWhatsApp: (data: { to: string; recipientName?: string; body: string }) =>
    api.post('/communication/whatsapp', data).then((r) => r.data),
  // Channel settings (org defaults / branch overrides)
  getSettings: (params?: { scope?: 'org' | 'branch'; branchId?: string }) =>
    api.get('/communication/settings', { params }).then((r) => r.data),
  updateSettings: (data: { scope: 'org' | 'branch'; branchId?: string; whatsapp?: any; email?: any }) =>
    api.put('/communication/settings', data).then((r) => r.data),
  // WhatsApp device pairing (MsgHex proxied — the API secret never reaches the browser again)
  createWhatsAppDevice: (data: { scope: 'org' | 'branch'; branchId?: string; deviceName?: string; apiSecret?: string }) =>
    api.post('/communication/whatsapp/device/create', data).then((r) => r.data),
  getDeviceStatus: (params: { scope: 'org' | 'branch'; branchId?: string }) =>
    api.get('/communication/whatsapp/device/status', { params }).then((r) => r.data),
  disconnectDevice: (data: { scope: 'org' | 'branch'; branchId?: string }) =>
    api.post('/communication/whatsapp/device/disconnect', data).then((r) => r.data),
  // Test sends
  testEmail: (data: { to: string }) => api.post('/communication/test/email', data).then((r) => r.data),
  testWhatsApp: (data: { to: string }) => api.post('/communication/test/whatsapp', data).then((r) => r.data),
  // Templates
  getTemplates: (params?: { purpose?: string }) =>
    api.get('/communication/templates', { params }).then((r) => r.data),
  createTemplate: (data: { purpose: TemplatePurpose; name: string; subject: string; bodyHtml: string; bodyText: string }) =>
    api.post('/communication/templates', data).then((r) => r.data),
  updateTemplate: (id: string, data: { purpose: TemplatePurpose; name: string; subject: string; bodyHtml: string; bodyText: string }) =>
    api.put(`/communication/templates/${id}`, data).then((r) => r.data),
  deleteTemplate: (id: string) => api.delete(`/communication/templates/${id}`).then((r) => r.data),
  previewTemplate: (data: { templateId?: string; purpose?: string; subject?: string; bodyHtml?: string; bodyText?: string; sampleContext?: Record<string, string> }) =>
    api.post('/communication/templates/preview', data).then((r) => r.data),
  // Bulk template send
  send: (data: SendMessagePayload) => api.post('/communication/send', data).then((r) => r.data),
};
