import api from '@/lib/api';

export interface Membership {
  _id: string;
  organizationId: string;
  organizationName: string;
  organizationCode?: string;
  role: string;
  branchId?: string;
  permissions?: any[];
  status: 'active' | 'inactive';
  isHome: boolean;
}

export interface UserMembershipsResponse {
  user: { _id: string; name: string; email: string; homeOrganizationId?: string; homeRole?: string };
  memberships: Membership[];
  homeOrganizationName?: string;
}

const membershipService = {
  getForUser: (userId: string) =>
    api.get(`/users/${userId}/memberships`).then((r) => r.data),
  create: (userId: string, data: { organizationId: string; role: string; branchId?: string }) =>
    api.post(`/users/${userId}/memberships`, data).then((r) => r.data),
  update: (membershipId: string, data: { role?: string; branchId?: string; status?: string }) =>
    api.put(`/users/memberships/${membershipId}`, data).then((r) => r.data),
  remove: (membershipId: string) =>
    api.delete(`/users/memberships/${membershipId}`).then((r) => r.data),
};

export default membershipService;
