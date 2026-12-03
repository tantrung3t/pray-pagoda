import { useState } from 'react'
import { useStore } from '../store'
import { doAction, player } from '../lib/player'
import { WISH_TREE } from '../lib/layout'
import { newEventId } from '../net/protocol'
import { sendEvent } from '../net/connection'
import { remoteRibbonSlots } from '../net/shared'

export function WishPanel() {
  const close = () => useStore.getState().setPanel(null)
  const hang = useStore((s) => s.hangWish)
  const toast = useStore((s) => s.showToast)
  const [text, setText] = useState('')
  const [name, setName] = useState('')
  const trimmed = text.trim()

  const onHang = () => {
    if (!trimmed) return
    close()
    doAction('toss', 1.3)
    // release the ribbon from the visitor's raised hand
    setTimeout(() => {
      const from: [number, number, number] = [player.pos.x - WISH_TREE.x, player.pos.y + 1.9, player.pos.z - WISH_TREE.z]
      // shared with the room: the ribbon (branch slot, where it was thrown from), never the text or signature
      const eid = newEventId()
      const slot = hang(trimmed, name.trim(), from, eid, remoteRibbonSlots())
      sendEvent('wish', { s: slot, f: from }, eid)
    }, 450)
    toast('Lời nguyện của bạn đã được treo lên cây. Bấm vào dải vải để đọc lại.')
  }

  return (
    <div className="modal-backdrop" onClick={close}>
      <div className="modal" role="dialog" aria-label="Treo lời nguyện" onClick={(e) => e.stopPropagation()}>
        <button className="close" aria-label="Đóng" onClick={close}>
          ×
        </button>
        <h2>🎋 Cây ước nguyện</h2>
        <p className="lead">Viết lời nguyện lên dải vải đỏ rồi tung lên cành cây. Lời nguyện chỉ lưu trên máy của bạn.</p>

        <label className="field-label" htmlFor="wish-text">
          Lời nguyện
        </label>
        <textarea id="wish-text" rows={3} maxLength={100} placeholder="Con nguyện…" value={text} onChange={(e) => setText(e.target.value)} />
        <div className="counter">{text.length}/100</div>

        <label className="field-label" htmlFor="wish-name">
          Ký tên (không bắt buộc)
        </label>
        <input id="wish-name" className="input" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />

        <button className="btn-primary wide" disabled={!trimmed} onClick={onHang}>
          Treo lên cây
        </button>
      </div>
    </div>
  )
}
