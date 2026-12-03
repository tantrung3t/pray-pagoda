import { useState } from 'react'
import { lanternSeed, useStore, type LanternColor } from '../store'
import { LANTERN_COLORS, newEventId } from '../net/protocol'
import { sendEvent } from '../net/connection'
import { softChime } from '../lib/audio'
import { doAction } from '../lib/player'

const COLORS: { key: LanternColor; label: string; swatch: string }[] = [
  { key: 'pink', label: 'Hồng', swatch: '#f48fb1' },
  { key: 'yellow', label: 'Vàng', swatch: '#ffd54f' },
  { key: 'red', label: 'Đỏ', swatch: '#e53935' },
  { key: 'white', label: 'Trắng', swatch: '#fff3e0' },
]

export function LanternPanel() {
  const close = () => useStore.getState().setPanel(null)
  const release = useStore((s) => s.releaseLantern)
  const toast = useStore((s) => s.showToast)
  const [color, setColor] = useState<LanternColor>('pink')
  const [wish, setWish] = useState('')

  const onRelease = () => {
    close()
    // kneel down at the edge of the landing and set the lantern on the water
    doAction('crouch', 2.2)
    setTimeout(() => {
      // shared with the room: colour and motion seed only, never the wish
      const eid = newEventId()
      const lantern = release(color, wish.trim(), eid)
      sendEvent('lantern', { c: LANTERN_COLORS.indexOf(color), s: lanternSeed(lantern) }, eid)
      softChime()
    }, 1000)
    toast('Hoa đăng của bạn sẽ trôi theo dòng sông. Bấm vào hoa đăng để xem lại lời nguyện.')
  }

  return (
    <div className="modal-backdrop" onClick={close}>
      <div className="modal" role="dialog" aria-label="Thả hoa đăng" onClick={(e) => e.stopPropagation()}>
        <button className="close" aria-label="Đóng" onClick={close}>
          ×
        </button>
        <h2>🏮 Thả hoa đăng</h2>
        <p className="lead">Thả một ngọn hoa đăng xuống dòng sông trước chùa, gửi theo lời nguyện cầu bình an hoặc tưởng nhớ người thân.</p>

        <label className="field-label">Màu hoa đăng</label>
        <div className="pills">
          {COLORS.map((c) => (
            <button key={c.key} className={color === c.key ? 'on' : ''} onClick={() => setColor(c.key)}>
              <span className="swatch" style={{ background: c.swatch }} /> {c.label}
            </button>
          ))}
        </div>

        <label className="field-label" htmlFor="lantern-wish">
          Lời nguyện (không bắt buộc, chỉ lưu trên máy của bạn)
        </label>
        <textarea id="lantern-wish" rows={3} maxLength={160} placeholder="Nguyện cầu cho…" value={wish} onChange={(e) => setWish(e.target.value)} />

        <button className="btn-primary wide" onClick={onRelease}>
          Thả hoa đăng
        </button>
      </div>
    </div>
  )
}
