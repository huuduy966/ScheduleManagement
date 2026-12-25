import type { CreateNoteRequest, NoteDto, NoteQuery, UpdateNoteRequest } from '../types/note'
import type { HttpClient } from './http'

export type NoteApi = {
  list: (query?: NoteQuery) => Promise<NoteDto[]>
  create: (data: CreateNoteRequest) => Promise<NoteDto>
  update: (id: number, data: UpdateNoteRequest) => Promise<NoteDto>
  remove: (id: number) => Promise<void>
}

export function createNoteApi(http: HttpClient): NoteApi {
  return {
    list: (query) =>
      http.request<NoteDto[]>('/notes', {
        query: { maSuKien: query?.maSuKien, maNhom: query?.maNhom },
      }),
    create: (data) => http.request<NoteDto>('/notes', { method: 'POST', body: data }),
    update: (id, data) => http.request<NoteDto>(`/notes/${id}`, { method: 'PUT', body: data }),
    remove: (id) => http.request<void>(`/notes/${id}`, { method: 'DELETE' }),
  }
}
