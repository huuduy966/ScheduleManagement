import type {
  AddMemberRequest,
  CreateGroupRequest,
  GroupDto,
  GroupMemberDto,
  UpdateGroupRequest,
  UpdateSharingRequest,
} from '../types/group'
import type { HttpClient } from './http'

export type GroupApi = {
  list: () => Promise<GroupDto[]>
  create: (data: CreateGroupRequest) => Promise<GroupDto>
  update: (id: number, data: UpdateGroupRequest) => Promise<GroupDto>
  remove: (id: number) => Promise<void>
  updateSharing: (id: number, data: UpdateSharingRequest) => Promise<GroupDto>
  listMembers: (id: number) => Promise<GroupMemberDto[]>
  addMember: (id: number, data: AddMemberRequest) => Promise<GroupMemberDto>
  removeMember: (id: number, maND: number) => Promise<void>
}

export function createGroupApi(http: HttpClient): GroupApi {
  return {
    list: () => http.request<GroupDto[]>('/groups'),
    create: (data) => http.request<GroupDto>('/groups', { method: 'POST', body: data }),
    update: (id, data) => http.request<GroupDto>(`/groups/${id}`, { method: 'PUT', body: data }),
    remove: (id) => http.request<void>(`/groups/${id}`, { method: 'DELETE' }),
    updateSharing: (id, data) =>
      http.request<GroupDto>(`/groups/${id}/sharing`, { method: 'PATCH', body: data }),
    listMembers: (id) => http.request<GroupMemberDto[]>(`/groups/${id}/members`),
    addMember: (id, data) =>
      http.request<GroupMemberDto>(`/groups/${id}/members`, { method: 'POST', body: data }),
    removeMember: (id, maND) =>
      http.request<void>(`/groups/${id}/members/${maND}`, { method: 'DELETE' }),
  }
}
