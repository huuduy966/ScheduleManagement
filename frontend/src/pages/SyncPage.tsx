import { Workspace } from '../components/layout/Workspace'
import SyncPanel from '../features/sync/SyncPanel'
export default function SyncPage() {
  return (
    <Workspace title="Đồng bộ">
      <SyncPanel />
    </Workspace>
  )
}
