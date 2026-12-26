import { useCallback, useEffect, useRef, useState } from 'react'
import { addDays } from 'date-fns'
import { RefreshCw, UserRound, Users, Link2 } from 'lucide-react'
import { Button } from '../components/ui/Controls'
import { Workspace } from '../components/layout/Workspace'
import { isProblem, message } from '../services/eventService'
import type { EventDto } from '../types/event'
import type { SyncResultDto } from '../types/sync'
import { useSession } from '../features/auth/SessionProvider'
import SyncPanel from '../features/sync/SyncPanel'
import { useShell } from '../components/layout/AppShell'
import styles from '../components/layout/context.module.css'

export default function SyncPage() {
  const { client, mode, id, user, groups, refresh } = useSession()
  const { closeDrawer, focusControl } = useShell()
  const googleButton = useRef<HTMLButtonElement>(null)
  const [rowsError, setRowsError] = useState('')
  const [group, setGroup] = useState<number | null>(null)
  const [rows, setRows] = useState<EventDto[]>([])
  const [liveResults, setLiveResults] = useState<Map<number | null, SyncResultDto>>(new Map())
  const [loadingRows, setLoadingRows] = useState(mode === 'api')
  const lastRequest = useRef<symbol | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const loadRows = useCallback(async () => {
    const request = Symbol()
    lastRequest.current = request
    if (mode !== 'api') return
    setRowsError('')
    setLoadingRows(true)
    try {
      const now = new Date()
      const range = {
        from: addDays(now, -30).toISOString(),
        to: addDays(now, 60).toISOString(),
      }
      const data = await client.events.list(range, group ?? undefined)
      if (request === lastRequest.current) setRows(data)
    } catch (err) {
      if (request !== lastRequest.current) return
      setRows([])
      setRowsError(
        isProblem(err)
          ? message(err)
          : err instanceof Error
            ? err.message
            : 'Không thể tải trạng thái sự kiện.',
      )
    } finally {
      if (request === lastRequest.current) setLoadingRows(false)
    }
  }, [client, mode, group])

  useEffect(() => {
    void loadRows()
    return () => {
      lastRequest.current = null
    }
  }, [loadRows])

  if (!user) return null

  const displayRows = mode === 'mock' ? (client.mockDb?.syncRows(id, group) ?? []) : rows
  const last = mode === 'mock' ? client.mockSync?.last(user, group) : liveResults.get(group)

  async function run() {
    if (busy) return
    closeDrawer()
    setBusy(true)
    setError('')
    try {
      if (mode === 'mock') {
        await new Promise((resolve) => setTimeout(resolve, 650))
        if (!lastRequest.current) return
      }
      const result = await client.sync.sync({ huongDongBo: 'HaiChieu', maNhom: group })
      if (!lastRequest.current) return
      if (mode === 'mock') refresh()
      else {
        setLiveResults((prev) => {
          const next = new Map(prev)
          next.set(group, result)
          return next
        })
        await loadRows()
      }
    } catch (err) {
      setError(
        isProblem(err)
          ? message(err)
          : err instanceof Error
            ? err.message
            : 'Không thể đồng bộ Google Calendar.',
      )
    } finally {
      setBusy(false)
    }
  }

  const choices = [{ maNhom: null, tenNhom: 'Cá nhân' }, ...groups.filter((g) => g.laTruongNhom)]
  const target = choices.find((g) => g.maNhom === group)?.tenNhom ?? 'Nhóm không khả dụng'
  const linked = user.daLienKetGoogle
  const goToGoogle = () => focusControl(googleButton.current)
  // API kiểm tra quyền và liên kết theo lịch đích, kể cả khi chưa liên kết cá nhân.
  const action =
    linked || mode === 'api' ? (
      <Button primary disabled={busy} aria-busy={busy} onClick={() => void run()}>
        <RefreshCw size={16} />
        {busy
          ? 'Đang đồng bộ…'
          : error || last?.trangThai === 'ChuaHoanTat'
            ? 'Thử lại'
            : 'Đồng bộ ngay'}
      </Button>
    ) : (
      <Button primary onClick={goToGoogle}>
        <Link2 size={16} />
        Kết nối Google
      </Button>
    )
  const tools = (
    <div className={styles.panel}>
      <h2>Lịch đồng bộ</h2>
      {choices.map(({ maNhom, tenNhom }) => {
        const Icon = maNhom === null ? UserRound : Users
        return (
          <button
            key={maNhom ?? 'personal'}
            className={styles.item}
            disabled={busy}
            aria-pressed={group === maNhom}
            onClick={() => {
              if (group !== maNhom) {
                setError('')
                setRows([])
                setRowsError('')
                setLoadingRows(mode === 'api')
                setGroup(maNhom)
              }
              closeDrawer()
            }}
          >
            <Icon size={16} />
            <span className={styles.name} title={tenNhom}>
              {tenNhom}
            </span>
          </button>
        )
      })}
      <button className={styles.item} onClick={goToGoogle} disabled={busy}>
        <Link2 size={16} />
        Google · {linked ? 'Đã liên kết' : 'Chưa liên kết'}
      </button>
    </div>
  )
  return (
    <Workspace title="Đồng bộ" action={action} tools={tools}>
      <SyncPanel
        target={target}
        googleButton={googleButton}
        busy={busy}
        last={last}
        error={error}
        displayRows={displayRows}
        loadingRows={loadingRows}
        rowsError={rowsError}
        retryRows={() => void loadRows()}
      />
    </Workspace>
  )
}
