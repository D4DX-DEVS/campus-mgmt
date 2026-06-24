import api from '@/lib/api';

export interface ParentChild {
  _id: string;
  name: string;
  admissionNo?: string;
  class?: string;
  section?: string;
  rollNumber?: string;
  photo?: string;
  gender?: string;
}

const parentService = {
  getChildren: () => api.get('/parent-portal/children').then((r) => r.data),
  getProfile: (childId: string) => api.get(`/parent-portal/child/${childId}/profile`).then((r) => r.data),
  getAttendance: (childId: string, params?: { month?: number; year?: number }) =>
    api.get(`/parent-portal/child/${childId}/attendance`, { params }).then((r) => r.data),
  getMarks: (childId: string, params?: { academicYear?: string }) =>
    api.get(`/parent-portal/child/${childId}/marks`, { params }).then((r) => r.data),
  getFees: (childId: string) => api.get(`/parent-portal/child/${childId}/fees`).then((r) => r.data),
  getBooks: (childId: string) => api.get(`/parent-portal/child/${childId}/books`).then((r) => r.data),
};

export default parentService;
