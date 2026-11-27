import { useState } from 'react'
import { useStore } from '../store'

export function WishPanel() {
  const close = () => useStore.getState().setPanel(null)
  const hang = useStore((s) => s.hangWish)
  const goTo = useStore((s) => s.goTo)
  const toast = useStore((s) => s.showToast)
  const [text, setText] = useState('')
  const [name, setName] = useState('')
  const trimmed = text.trim()

  const onHang = () => {
    if (!trimmed) return
    goTo('wish')
    close()
    setTimeout(() => hang(trimmed, name.trim()), 1500)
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
