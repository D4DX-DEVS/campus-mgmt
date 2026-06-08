/**
 * Maker-tools data adapter.
 *
 * Re-exports the exact type names and action functions the ported Zenithia
 * maker components import from "@/lib/actions", implemented against the Campus
 * Management API. This lets the maker components be ported with their import
 * paths unchanged.
 */

import api, { apiClient } from './api';

/* ------------------------------- Types ---------------------------------- */

export interface StudentDTO {
  id: string;
  admissionNo: string;
  name: string;
  klass: string;
  gender: string;
  dob: string;
  fatherName: string;
  motherName: string;
  mobile: string;
  bloodGroup: string;
  address: string;
  photoUrl: string | null;
}

export interface StaffDTO {
  id: string;
  name: string;
  designation: string;
  category: string;
  signature: string | null;
}

/* ------------------------------ Helpers --------------------------------- */

function toDateInput(value: unknown): string {
  if (!value) return '';
  const d = new Date(value as string);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}

function naturalSort(a: string, b: string): number {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
}

function mapStudent(s: any): StudentDTO {
  return {
    id: String(s._id ?? s.id ?? ''),
    admissionNo: s.admissionNo ?? '',
    name: s.name ?? '',
    klass: s.class ?? s.className ?? '',
    gender: s.gender ?? '',
    dob: toDateInput(s.dateOfBirth),
    fatherName: s.fatherName ?? s.guardianName ?? '',
    motherName: s.motherName ?? '',
    mobile: s.fatherPhone ?? s.guardianPhone ?? s.motherPhone ?? '',
    bloodGroup: s.bloodGroup ?? '',
    address: s.address ?? '',
    photoUrl: s.photoUrl ?? s.photo ?? null,
  };
}

function mapStaff(s: any): StaffDTO {
  return {
    id: String(s._id ?? s.id ?? ''),
    name: s.name ?? '',
    designation: s.designation ?? '',
    category: s.category ?? 'staff',
    signature: s.signatureUrl ?? null,
  };
}

/* ------------------------------ Students -------------------------------- */

export async function listStudentsAction(klass?: string): Promise<StudentDTO[]> {
  const params: Record<string, unknown> = { limit: 5000, sortBy: 'name', sortOrder: 'asc' };
  if (klass) params.class = klass;
  const res = await apiClient.get<any[]>('/students', params);
  const rows = (res.data?.data as any[]) ?? [];
  return rows.map(mapStudent);
}

export async function listClassesAction(): Promise<string[]> {
  const students = await listStudentsAction();
  const set = new Set<string>();
  for (const s of students) if (s.klass) set.add(s.klass);
  return Array.from(set).sort(naturalSort);
}

/* ----------------------- Signatories (report staff) --------------------- */

export async function listStaffAction(): Promise<StaffDTO[]> {
  const res = await apiClient.get<any[]>('/signatories');
  const rows = (res.data?.data as any[]) ?? [];
  return rows.map(mapStaff);
}

export async function saveStaffAction(input: {
  id?: string;
  name: string;
  designation: string;
  category: string;
  signatureUrl: string | null;
}): Promise<{ ok: boolean; id?: string; error?: string }> {
  const payload = {
    name: input.name,
    designation: input.designation,
    category: input.category,
    signatureUrl: input.signatureUrl ?? '',
  };
  try {
    if (input.id) {
      const res = await apiClient.put<any>(`/signatories/${input.id}`, payload);
      return { ok: true, id: String(res.data?.data?._id ?? input.id) };
    }
    const res = await apiClient.post<any>('/signatories', payload);
    return { ok: true, id: String(res.data?.data?._id ?? '') };
  } catch (err: any) {
    return { ok: false, error: err?.response?.data?.message || 'Could not save signatory' };
  }
}

export async function deleteStaffAction(id: string): Promise<{ ok: boolean; error?: string }> {
  try {
    await apiClient.delete(`/signatories/${id}`);
    return { ok: true };
  } catch (err: any) {
    return { ok: false, error: err?.response?.data?.message || 'Could not delete signatory' };
  }
}

/* ------------------------------- Gallery -------------------------------- */

export async function addImageToGalleryAction(
  imageUrl: string,
  title = '',
  category = 'Events',
): Promise<{ ok: boolean; error?: string }> {
  if (!imageUrl) return { ok: false, error: 'No image provided' };
  try {
    await apiClient.post('/website/gallery', {
      imageUrl,
      title: title.trim(),
      category: category.trim() || 'Events',
      order: 0,
      published: true,
    });
    return { ok: true };
  } catch (err: any) {
    return { ok: false, error: err?.response?.data?.message || 'Could not add to gallery' };
  }
}

/* ------------------------------- Uploads -------------------------------- */

/**
 * Upload a generated image / signature blob to Campus storage and return its
 * public CDN URL. Replaces the standalone "/api/upload" POST the Zenithia
 * makers used.
 */
export async function uploadMakerImage(file: Blob, filename = 'maker.png'): Promise<string> {
  const fd = new FormData();
  const name = (file as File).name || filename;
  fd.append('logo', file, name);
  const res = await api.post('/upload/logo', fd, {
    headers: { 'Content-Type': undefined as unknown as string },
  });
  const data = res.data?.data ?? {};
  const url = data.cdnUrl || data.directUrl || data.logoPath;
  if (!url) throw new Error('Upload failed');
  return url as string;
}
