import { useMemo, useState } from 'react'
import { useStore } from '../store'
import { strikeMatch, knockMo } from '../lib/audio'
import { lunarLabel, solarToLunar } from '../lib/lunar'
import { doAction, player } from '../lib/player'
import { INCENSE_PLANT_MS, newEventId } from '../net/protocol'
import { sendEvent } from '../net/connection'
import { remoteStickSlots } from '../net/shared'

const INTENTIONS = [
  { key: 'an', label: 'Cầu an', text: 'cầu cho gia đình được bình an, mạnh khỏe, mọi sự hanh thông' },
  { key: 'sieu', label: 'Cầu siêu', text: 'cầu cho hương linh người thân đã khuất được siêu sinh tịnh độ' },
  { key: 'hoc', label: 'Học hành, công việc', text: 'cầu cho việc học hành, công việc được sáng suốt, thuận lợi' },
  { key: 'tam', label: 'Tĩnh tâm', text: 'nguyện cho tâm được an tịnh, buông bỏ phiền não, sống thiện lành' },
]

export function IncensePanel() {
  const close = () => useStore.getState().setPanel(null)
  const light = useStore((s) => s.lightIncense)
  const toast = useStore((s) => s.showToast)
  const [count, setCount] = useState(3)
  const [intention, setIntention] = useState(INTENTIONS[0].key)
  const [wish, setWish] = useState('')
  const lunar = useMemo(() => lunarLabel(solarToLunar(new Date())), [])
  const it = INTENTIONS.find((i) => i.key === intention)!

  const onLight = () => {
    close()
    // the visitor raises the incense, bows, then plants the sticks in the urn
    strikeMatch()
    player.incenseCount = count
    doAction('pray', 5.5)
    // shared with the room when lit (so the others see the sticks in the visitor's hands): the number of
    // sticks only, never the intention or wish
    const eid = newEventId()
    sendEvent('incense', { c: count }, eid)
    setTimeout(() => {
      light(count, it.label, wish.trim(), eid, remoteStickSlots())
      knockMo(true)
    }, INCENSE_PLANT_MS)
    toast(`Bạn đã thắp ${count} nén nhang – ${it.label.toLowerCase()}. Nhang sẽ cháy trong khoảng 20 phút.`)
  }

  return (
    <div className="modal-backdrop" onClick={close}>
      <div className="modal" role="dialog" aria-label="Thắp nhang" onClick={(e) => e.stopPropagation()}>
        <button className="close" aria-label="Đóng" onClick={close}>
          ×
        </button>
        <h2>🪔 Thắp nhang</h2>

        <label className="field-label">Số nén nhang</label>
        <div className="segmented big">
          {[1, 3, 5].map((n) => (
            <button key={n} className={count === n ? 'on' : ''} onClick={() => setCount(n)}>
              {n} nén
            </button>
          ))}
        </div>

        <label className="field-label">Tâm nguyện</label>
        <div className="pills">
          {INTENTIONS.map((i) => (
            <button key={i.key} className={intention === i.key ? 'on' : ''} onClick={() => setIntention(i.key)}>
              {i.label}
            </button>
          ))}
        </div>

        <div className="prayer">
          <p>Nam Mô A Di Đà Phật (3 lần).</p>
          <p>
            Con kính lạy chư Phật mười phương, chư vị Bồ Tát. Hôm nay, {lunar.charAt(0).toLowerCase() + lunar.slice(1)}, con thành tâm dâng nén hương thơm, {it.text}.
          </p>
          <p>Con xin nguyện sống thiện lành, giữ tâm trong sáng. Nam Mô A Di Đà Phật.</p>
        </div>

        <label className="field-label" htmlFor="wish">
          Lời nguyện riêng (không bắt buộc, chỉ lưu trên máy của bạn)
        </label>
        <textarea id="wish" rows={3} maxLength={300} placeholder="Con xin nguyện…" value={wish} onChange={(e) => setWish(e.target.value)} />

        <button className="btn-primary wide" onClick={onLight}>
          Thắp {count} nén nhang
        </button>
      </div>
    </div>
  )
}
