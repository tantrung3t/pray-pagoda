import { useUpdateState, reloadPage } from '../lib/updates'

/** Offers a reload once a newer build is active (shown inside the scene, never forced). */
export function UpdateToast() {
  const ready = useUpdateState((s) => s.ready)
  if (!ready) return null
  return (
    <div className="update-toast" role="status">
      <span>Đã có phiên bản mới</span>
      <button className="action" onClick={reloadPage}>
        Tải lại
      </button>
      <button className="update-close" aria-label="Để sau" title="Để sau" onClick={() => useUpdateState.setState({ ready: false })}>
        ✕
      </button>
    </div>
  )
}
