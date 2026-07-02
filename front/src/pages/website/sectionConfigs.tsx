import type {
  WebsiteFacility,
  WebsiteFeature,
  WebsiteProgram,
  WebsiteGalleryImage,
  WebsiteTestimonial,
} from '@/services/websiteService';
import type { WebsiteSectionKey } from '@/hooks/useWebsite';

/**
 * Config objects consumed by the generic `SectionTab` component — extracted
 * from the five near-identical Facilities/Features/Programs/Gallery/
 * Testimonials tabs in the old Website.tsx monolith.
 */

export interface SectionFieldConfig {
  key: string;
  label: string;
  kind: 'text' | 'textarea' | 'number' | 'date' | 'image';
  aspect?: 'video' | 'square';
}

/** Union of the row types accepted by useWebsiteList/useWebsiteSectionMutations. */
export type SectionItem =
  | WebsiteFacility
  | WebsiteFeature
  | WebsiteProgram
  | WebsiteGalleryImage
  | WebsiteTestimonial;

export interface SectionConfig<T extends SectionItem> {
  section: WebsiteSectionKey;
  /** e.g. "Facility" — used in dialog titles and save/error toasts. */
  titleSingular: string;
  /** e.g. "Facilities" — used as the section heading and search placeholder. */
  titlePlural: string;
  emptyForm: Record<string, any>;
  fields: SectionFieldConfig[];
  showOrder?: boolean;
  validate: (form: Record<string, any>) => string | null;
  fromItem: (item: T) => Record<string, any>;
  toPayload?: (form: Record<string, any>) => Record<string, any>;
  getRow: (item: T) => { title: string; subtitle?: string; imageUrl?: string };
  deleteDescription: (item: T) => string;
}

export const facilitiesConfig: SectionConfig<WebsiteFacility> = {
  section: 'facilities',
  titleSingular: 'Facility',
  titlePlural: 'Facilities',
  emptyForm: { title: '', description: '', imageUrl: '', icon: '', order: 0, published: true },
  fields: [
    { key: 'title', label: 'Title', kind: 'text' },
    { key: 'description', label: 'Description', kind: 'textarea' },
    { key: 'imageUrl', label: 'Image', kind: 'image' },
    { key: 'icon', label: 'Icon', kind: 'text' },
    { key: 'order', label: 'Order', kind: 'number' },
  ],
  showOrder: true,
  validate: (form) => (!form.title?.trim() ? 'Title is required.' : null),
  fromItem: (it) => ({
    title: it.title,
    description: it.description || '',
    imageUrl: it.imageUrl || '',
    icon: it.icon || '',
    order: it.order ?? 0,
    published: it.published,
  }),
  getRow: (it) => ({ title: it.title, subtitle: it.description, imageUrl: it.imageUrl }),
  deleteDescription: (it) => `Delete "${it.title}"?`,
};

export const featuresConfig: SectionConfig<WebsiteFeature> = {
  section: 'features',
  titleSingular: 'Feature',
  titlePlural: 'Features',
  emptyForm: { title: '', description: '', icon: '', order: 0, published: true },
  fields: [
    { key: 'title', label: 'Title', kind: 'text' },
    { key: 'description', label: 'Description', kind: 'textarea' },
    { key: 'icon', label: 'Icon', kind: 'text' },
    { key: 'order', label: 'Order', kind: 'number' },
  ],
  showOrder: true,
  validate: (form) => (!form.title?.trim() ? 'Title is required.' : null),
  fromItem: (it) => ({
    title: it.title,
    description: it.description || '',
    icon: it.icon || '',
    order: it.order ?? 0,
    published: it.published,
  }),
  getRow: (it) => ({ title: it.title, subtitle: it.description }),
  deleteDescription: (it) => `Delete "${it.title}"?`,
};

export const programsConfig: SectionConfig<WebsiteProgram> = {
  section: 'programs',
  titleSingular: 'Program',
  titlePlural: 'Programs',
  emptyForm: { title: '', description: '', date: '', location: '', imageUrl: '', published: true },
  fields: [
    { key: 'title', label: 'Title', kind: 'text' },
    { key: 'description', label: 'Description', kind: 'textarea' },
    { key: 'date', label: 'Date', kind: 'date' },
    { key: 'location', label: 'Location', kind: 'text' },
    { key: 'imageUrl', label: 'Image', kind: 'image' },
  ],
  showOrder: false,
  validate: (form) => (!form.title?.trim() ? 'Title is required.' : null),
  fromItem: (it) => ({
    title: it.title,
    description: it.description || '',
    date: it.date ? it.date.slice(0, 10) : '',
    location: it.location || '',
    imageUrl: it.imageUrl || '',
    published: it.published,
  }),
  toPayload: (form) => ({
    title: form.title,
    description: form.description,
    location: form.location,
    imageUrl: form.imageUrl,
    published: form.published,
    date: form.date ? new Date(form.date).toISOString() : undefined,
  }),
  getRow: (it) => ({
    title: it.title,
    subtitle: [it.location, it.date ? new Date(it.date).toLocaleDateString() : ''].filter(Boolean).join(' • '),
    imageUrl: it.imageUrl,
  }),
  deleteDescription: (it) => `Delete "${it.title}"?`,
};

export const galleryConfig: SectionConfig<WebsiteGalleryImage> = {
  section: 'gallery',
  titleSingular: 'Image',
  titlePlural: 'Gallery',
  emptyForm: { title: '', category: 'Campus', imageUrl: '', order: 0, published: true },
  fields: [
    { key: 'imageUrl', label: 'Image', kind: 'image' },
    { key: 'title', label: 'Title', kind: 'text' },
    { key: 'category', label: 'Category', kind: 'text' },
    { key: 'order', label: 'Order', kind: 'number' },
  ],
  showOrder: true,
  validate: (form) => (!form.imageUrl?.trim() ? 'Image URL is required.' : null),
  fromItem: (it) => ({
    title: it.title || '',
    category: it.category || 'Campus',
    imageUrl: it.imageUrl,
    order: it.order ?? 0,
    published: it.published,
  }),
  getRow: (it) => ({ title: it.title || it.category, subtitle: it.category, imageUrl: it.imageUrl }),
  deleteDescription: () => 'Delete this image?',
};

export const testimonialsConfig: SectionConfig<WebsiteTestimonial> = {
  section: 'testimonials',
  titleSingular: 'Testimonial',
  titlePlural: 'Testimonials',
  emptyForm: { name: '', role: '', message: '', imageUrl: '', rating: 5, order: 0, published: true },
  fields: [
    { key: 'name', label: 'Name', kind: 'text' },
    { key: 'role', label: 'Role / Designation', kind: 'text' },
    { key: 'message', label: 'Message', kind: 'textarea' },
    { key: 'imageUrl', label: 'Photo', kind: 'image', aspect: 'square' },
    { key: 'rating', label: 'Rating (0-5)', kind: 'number' },
    { key: 'order', label: 'Order', kind: 'number' },
  ],
  showOrder: true,
  validate: (form) => (!form.name?.trim() ? 'Name is required.' : null),
  fromItem: (it) => ({
    name: it.name || '',
    role: it.role || '',
    message: it.message || '',
    imageUrl: it.imageUrl || '',
    rating: it.rating ?? 5,
    order: it.order ?? 0,
    published: it.published,
  }),
  getRow: (it) => ({
    title: it.name,
    subtitle: [it.role, it.rating ? `★ ${it.rating}` : ''].filter(Boolean).join(' · '),
    imageUrl: it.imageUrl,
  }),
  deleteDescription: () => 'Delete this testimonial?',
};
