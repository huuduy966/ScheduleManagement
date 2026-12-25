import { isValid, parseISO } from 'date-fns'

export type ScheduleKind = 'date' | 'month' | 'time'

export function scheduleValue(value: string, kind: ScheduleKind) {
  const text = value.trim()
  if (kind === 'time') {
    const time = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(text)
    return time ? time[1].padStart(2, '0') + ':' + time[2] : undefined
  }

  const date = kind === 'date'
  const iso = (date ? /^(\d{4})-(\d{2})-(\d{2})$/ : /^(\d{4})-(\d{2})$/).exec(text)
  const local = (date ? /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/ : /^(\d{1,2})\/(\d{4})$/).exec(text)
  if (!iso && !local) return undefined
  const year = iso?.[1] ?? local?.[date ? 3 : 2]
  const month = iso?.[2] ?? local?.[date ? 2 : 1].padStart(2, '0')
  const day = date ? (iso?.[3] ?? local?.[1].padStart(2, '0')) : '01'
  const key = year + '-' + month + '-' + day
  if (year === '0000' || !isValid(parseISO(key))) return undefined
  return date ? key : key.slice(0, 7)
}

export function displayScheduleValue(value: string, kind: ScheduleKind) {
  const normalized = scheduleValue(value, kind)
  if (!normalized) return value
  return kind === 'time' ? normalized : normalized.split('-').reverse().join('/')
}
