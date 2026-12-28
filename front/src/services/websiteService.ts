import api from '@/lib/api';

export interface WebsiteContent {
  _id?: string;
  organizationId?: string;
  schoolName: string;
  tagline: string;
  heroTitle: string;
  heroSubtitle: string;
  heroImageUrl?: string;
  aboutTitle: string;
  aboutBody: string;
  visionBody: string;
  missionBody: string;
  address: string;
  phone: string;
  email: string;
  whatsapp: string;
  mapEmbed: string;
  facebook: string;
  instagram: string;
  youtube: string;
  twitter: string;
  statStudents: string;
  statTeachers: string;
  statYears: string;
  statAwards: string;
  sectionOrder?: string[];
  navItems?: { label: string; href: string; external?: boolean }[];
  bannerImages?: string[];
  sectionDesigns?: Record<string, string>;
  pageDesigns?: Record<string, string>;
}

export interface WebsitePageSegment {
  id: string;
  type: 'html' | 'section' | 'form';
  title?: string;
  html?: string;
  sectionKey?: string;
  formSlug?: string;
  design?: string;
  visible: boolean;
}

export interface WebsitePage {
  _id: string;
  organizationId: string;
  title: string;
  slug: string;
  content: string;
  segments?: WebsitePageSegment[];
  isSystem?: boolean;
  published: boolean;
  order: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface WebsiteFacility {
  _id: string;
  organizationId: string;
  title: string;
  description: string;
  imageUrl?: string;
  icon?: string;
  order: number;
  published: boolean;
}

export interface WebsiteFeature {
  _id: string;
  organizationId: string;
  title: string;
  description: string;
  icon?: string;
  order: number;
  published: boolean;
}

export interface WebsiteProgram {
  _id: string;
  organizationId: string;
  title: string;
  description: string;
  date?: string;
  location: string;
  imageUrl?: string;
  published: boolean;
}

export interface WebsiteGalleryImage {
  _id: string;
  organizationId: string;
  title: string;
  category: string;
  imageUrl: string;
  order: number;
  published: boolean;
}

export interface WebsiteTestimonial {
  _id: string;
  organizationId: string;
  name: string;
  role: string;
  message: string;
  imageUrl?: string;
  rating?: number;
  order: number;
  published: boolean;
}

export interface WebsiteMessage {
  _id: string;
  organizationId: string;
  name: string;
  email: string;
  phone: string;
  subject: string;
  message: string;
  read: boolean;
  createdAt: string;
}

// School targeted by the Website screens. Only set for platform admins, who have
// no organization of their own.
let targetOrgId: string | null = null;
export const setWebsiteOrgId = (id: string | null) => { targetOrgId = id; };
export const getWebsiteOrgId = () => targetOrgId;

api.interceptors.request.use((config) => {
  if (targetOrgId && config.url?.startsWith('/website')) {
    config.params = { ...config.params, organizationId: targetOrgId };
  }
  return config;
});

const websiteService = {
  // Site content (singleton per org)
  getContent: () => api.get('/website/content').then((r) => r.data),
  updateContent: (data: Partial<WebsiteContent>) =>
    api.put('/website/content', data).then((r) => r.data),

  // Facilities
  getFacilities: (params?: { search?: string }) =>
    api.get('/website/facilities', { params }).then((r) => r.data),
  createFacility: (data: Partial<WebsiteFacility>) =>
    api.post('/website/facilities', data).then((r) => r.data),
  updateFacility: (id: string, data: Partial<WebsiteFacility>) =>
    api.put(`/website/facilities/${id}`, data).then((r) => r.data),
  deleteFacility: (id: string) =>
    api.delete(`/website/facilities/${id}`).then((r) => r.data),

  // Features
  getFeatures: (params?: { search?: string }) =>
    api.get('/website/features', { params }).then((r) => r.data),
  createFeature: (data: Partial<WebsiteFeature>) =>
    api.post('/website/features', data).then((r) => r.data),
  updateFeature: (id: string, data: Partial<WebsiteFeature>) =>
    api.put(`/website/features/${id}`, data).then((r) => r.data),
  deleteFeature: (id: string) =>
    api.delete(`/website/features/${id}`).then((r) => r.data),

  // Programs
  getPrograms: (params?: { search?: string }) =>
    api.get('/website/programs', { params }).then((r) => r.data),
  createProgram: (data: Partial<WebsiteProgram>) =>
    api.post('/website/programs', data).then((r) => r.data),
  updateProgram: (id: string, data: Partial<WebsiteProgram>) =>
    api.put(`/website/programs/${id}`, data).then((r) => r.data),
  deleteProgram: (id: string) =>
    api.delete(`/website/programs/${id}`).then((r) => r.data),

  // Gallery
  getGallery: (params?: { search?: string }) =>
    api.get('/website/gallery', { params }).then((r) => r.data),
  createGalleryImage: (data: Partial<WebsiteGalleryImage>) =>
    api.post('/website/gallery', data).then((r) => r.data),
  updateGalleryImage: (id: string, data: Partial<WebsiteGalleryImage>) =>
    api.put(`/website/gallery/${id}`, data).then((r) => r.data),
  deleteGalleryImage: (id: string) =>
    api.delete(`/website/gallery/${id}`).then((r) => r.data),

  // Testimonials
  getTestimonials: (params?: { search?: string }) =>
    api.get('/website/testimonials', { params }).then((r) => r.data),
  createTestimonial: (data: Partial<WebsiteTestimonial>) =>
    api.post('/website/testimonials', data).then((r) => r.data),
  updateTestimonial: (id: string, data: Partial<WebsiteTestimonial>) =>
    api.put(`/website/testimonials/${id}`, data).then((r) => r.data),
  deleteTestimonial: (id: string) =>
    api.delete(`/website/testimonials/${id}`).then((r) => r.data),

  // Custom pages (HTML content)
  getPages: () => api.get('/website/pages').then((r) => r.data),
  createPage: (data: Partial<WebsitePage>) =>
    api.post('/website/pages', data).then((r) => r.data),
  updatePage: (id: string, data: Partial<WebsitePage>) =>
    api.put(`/website/pages/${id}`, data).then((r) => r.data),
  deletePage: (id: string) =>
    api.delete(`/website/pages/${id}`).then((r) => r.data),

  // Contact messages (leads)
  getMessages: (params?: { read?: boolean }) =>
    api.get('/website/messages', { params }).then((r) => r.data),
  markMessageRead: (id: string, read = true) =>
    api.patch(`/website/messages/${id}/read`, { read }).then((r) => r.data),
  deleteMessage: (id: string) =>
    api.delete(`/website/messages/${id}`).then((r) => r.data),
};

export default websiteService;
