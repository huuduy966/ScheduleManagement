import { useNavigate } from 'react-router'
import { useSession } from '../../features/auth/SessionProvider'
import type { Calendar } from '../../features/calendar/useCalendar'
import { SampleSettings } from '../../mocks/SampleSettings'
import { Button } from '../ui/Controls'
import { Dialog } from '../ui/Feedback'
import { useShell } from './AppShell'

export function SettingsDialog({ calendar, help }: { calendar?: Calendar; help?: () => void }) {
  const { mode, switchUser, logout } = useSession()
  const { setSettings } = useShell()
  const navigate = useNavigate()
  const close = () => setSettings(false)
  return (
    <Dialog label="Cài đặt" onClose={close}>
      <Button
        onClick={() => {
          close()
          navigate('/profile')
        }}
      >
        Hồ sơ
      </Button>
      {help && (
        <Button onClick={help}>
          Phím tắt <kbd>?</kbd>
        </Button>
      )}
      {mode === 'mock' && (
        <SampleSettings
          calendar={calendar}
          apply={(id) => {
            close()
            calendar?.refresh()
            switchUser(id)
          }}
        />
      )}
      <Button onClick={() => logout()}>Đăng xuất</Button>
    </Dialog>
  )
}
