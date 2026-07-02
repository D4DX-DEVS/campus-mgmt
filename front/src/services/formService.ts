import api from '@/lib/api';

export type FormFieldType =
  | 'text' | 'textarea' | 'email' | 'phone' | 'number' | 'date'
  | 'select' | 'radio' | 'checkbox' | 'heading' | 'paragraph';

export interface FormFieldOption {
  label: string;
  value: string;
}
export interface FormField {
  key?: string;
  label: string;
  type: FormFieldType;
  required: boolean;
  placeholder?: string;
  helpText?: string;
  options: FormFieldOption[];
  order?: number;
}
export interface CustomForm {
  _id: string;
  title: string;
  slug: string;
  description?: string;
  purpose: 'admission' | 'enquiry' | 'vacancy' | 'event' | 'general';
  fields: FormField[];
  status: 'draft' | 'published' | 'closed';
  submitButtonText?: string;
  successMessage?: string;
  notifyEmail?: string;
  responseCount?: number;
  publicUrl?: string;
  createdAt?: string;
}

export interface FormResponse {
  _id: string;
  formId: string;
  formTitle?: string;
  purpose?: string;
  data: Record<string, any>;
  name?: string;
  email?: string;
  phone?: string;
  status: 'new' | 'contacted' | 'qualified' | 'converted' | 'rejected' | 'spam';
  assignedTo?: string;
  notes?: string;
  convertedAdmissionId?: string;
  source?: string;
  submittedAt?: string;
  createdAt?: string;
}

export const formService = {
  getForms: (params?: any) => api.get('/forms', { params }).then((r) => r.data),
  getForm: (id: string) => api.get(`/forms/${id}`).then((r) => r.data),
  createForm: (data: Partial<CustomForm>) => api.post('/forms', data).then((r) => r.data),
  updateForm: (id: string, data: Partial<CustomForm>) => api.put(`/forms/${id}`, data).then((r) => r.data),
  removeForm: (id: string) => api.delete(`/forms/${id}`).then((r) => r.data),

  getResponses: (formId: string, params?: any) => api.get(`/forms/${formId}/responses`, { params }).then((r) => r.data),
  updateResponse: (formId: string, rid: string, data: Partial<FormResponse>) =>
    api.patch(`/forms/${formId}/responses/${rid}`, data).then((r) => r.data),
  convertResponse: (formId: string, rid: string, data?: any) =>
    api.post(`/forms/${formId}/responses/${rid}/convert`, data || {}).then((r) => r.data),
  removeResponse: (formId: string, rid: string) =>
    api.delete(`/forms/${formId}/responses/${rid}`).then((r) => r.data),
};

export default formService;
