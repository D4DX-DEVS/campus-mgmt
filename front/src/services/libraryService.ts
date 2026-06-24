import api from '@/lib/api';

export interface LibraryBook {
  _id: string;
  title: string;
  author?: string;
  isbn?: string;
  category?: string;
  publisher?: string;
  edition?: string;
  year?: string;
  language?: string;
  shelf?: string;
  totalCopies: number;
  availableCopies: number;
  damagedCopies: number;
  lostCopies: number;
  price?: number;
  coverImageUrl?: string;
  notes?: string;
  createdAt?: string;
}

export interface BookIssue {
  _id: string;
  bookId: string;
  bookTitle: string;
  bookAuthor?: string;
  isbn?: string;
  borrowerType: 'student' | 'staff';
  borrowerId: string;
  borrowerName: string;
  classId?: string | null;
  className?: string;
  section?: string;
  issueDate: string;
  dueDate: string;
  returnDate?: string | null;
  status: 'issued' | 'returned' | 'lost';
  returnCondition?: 'good' | 'damaged' | 'lost' | null;
  fine: number;
  issuedBy?: string;
  receivedBy?: string;
  notes?: string;
  createdAt?: string;
}

export interface LibraryStats {
  titles: number;
  totalCopies: number;
  availableCopies: number;
  issuedNow: number;
  overdue: number;
  damaged: number;
  lost: number;
}

export const libraryService = {
  // Books
  getBooks: (params?: any) => api.get('/library/books', { params }).then((r) => r.data),
  createBook: (data: Partial<LibraryBook>) => api.post('/library/books', data).then((r) => r.data),
  updateBook: (id: string, data: Partial<LibraryBook>) => api.put(`/library/books/${id}`, data).then((r) => r.data),
  removeBook: (id: string) => api.delete(`/library/books/${id}`).then((r) => r.data),
  getBookHistory: (id: string) => api.get(`/library/books/${id}/history`).then((r) => r.data),

  // Issues
  getIssues: (params?: any) => api.get('/library/issues', { params }).then((r) => r.data),
  issueBook: (data: {
    bookId: string;
    borrowerType: 'student' | 'staff';
    borrowerId: string;
    issueDate?: string;
    dueDate: string;
    notes?: string;
  }) => api.post('/library/issues', data).then((r) => r.data),
  returnBook: (id: string, data: { returnDate?: string; returnCondition: 'good' | 'damaged' | 'lost'; fine?: number; notes?: string }) =>
    api.put(`/library/issues/${id}/return`, data).then((r) => r.data),
  removeIssue: (id: string) => api.delete(`/library/issues/${id}`).then((r) => r.data),

  // Stats
  getStats: () => api.get('/library/stats').then((r) => r.data),
};

export default libraryService;
