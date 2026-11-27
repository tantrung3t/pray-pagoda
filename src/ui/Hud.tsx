import { useEffect, useMemo, useState } from 'react'
import { BURN_MS, useStore } from '../store'
import { HOTSPOTS, HOTSPOT_ORDER } from '../lib/hotspots'
import { lunarLabel, lunarOccasion, solarToLunar } from '../lib/lunar'
import { setMuted } from '../lib/audio'
import { setMusicOn } from '../lib/music'
import type { TimeMode } from '../lib/world'

const TIME_OPTIONS: { key: TimeMode; label: string; icon: string }[] = [
  { key: 'auto', label: 'Theo giờ thật', icon: '🕰️' },
  { key: 'dawn', label: 'Bình minh', icon: '🌅' },
  { key: 'day', label: 'Ban ngày', icon: '☀️' },
  { key: 'dusk', label: 'Hoàng hôn', icon: '🌇' },
  { key: 'night', label: 'Đêm', icon: '🌙' },
]

function useNow(ms = 1000) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), ms)
    return () => clearInterval(id)
  }, [ms])
  return now
}

export function Hud() {
  const s = useStore()
  const now = useNow()
  const lunar = useMemo(() => solarToLunar(new Date()), [])
  const occasion = lunarOccasion(lunar)
  const [hint, setHint] = useState(true)

  useEffect(() => {
    s.pruneIncense()
  }, [Math.floor(now / 10000)])
  useEffect(() => {
    const id = setTimeout(() => setHint(false), 9000)
    return () => clearTimeout(id)
  }, [])

  const burning = s.incense.filter((i) => now - i.litAt < BURN_MS)
  const minutesLeft = burning.length ? Math.ceil((Math.max(...burning.map((i) => i.litAt)) + BURN_MS - now) / 60000) : 0

  return (
    <div className="hud">
      <header className="hud-top">
        <div className="chip date">
          <span>{lunarLabel(lunar)}</span>
          {occasion && <span className="badge">{occasion}</span>}
        </div>
        <div className="hud-top-right">
          <div className="segmented" role="group" aria-label="Thời gian trong ngày">
            {TIME_OPTIONS.map((o) => (
              <button key={o.key} className={s.timeMode === o.key ? 'on' : ''} title={o.label} aria-label={o.label} onClick={() => s.setTimeMode(o.key)}>
                {o.icon}
              </button>
            ))}
          </div>
          <button
            className={s.music ? 'chip icon' : 'chip icon off'}
            aria-label={s.music ? 'Tắt nhạc thiền' : 'Bật nhạc thiền'}
            title={s.music ? 'Tắt nhạc thiền' : 'Bật nhạc thiền'}
            onClick={() => {
              setMusicOn(!s.music)
              s.setMusic(!s.music)
            }}
          >
            🎵
          </button>
          <button
            className="chip icon"
            aria-label={s.sound ? 'Tắt âm thanh' : 'Bật âm thanh'}
            onClick={() => {
              setMuted(s.sound)
              s.setSound(!s.sound)
            }}
          >
            {s.sound ? '🔊' : '🔇'}
          </button>
        </div>
      </header>

      {burning.length > 0 && (
        <div className="chip burning" onClick={() => s.goTo('incense')}>
          🪔 {burning.length} nén nhang đang cháy · còn khoảng {minutesLeft} phút
        </div>
      )}

      {hint && <div className="hint">Kéo để xoay · Cuộn/chụm để phóng to · Nhấp xuống đất để đi tới</div>}
      {s.toast && <div className="toast">{s.toast}</div>}

      <footer className="hud-bottom" hidden={s.panel === 'sutra'}>
        <nav className="places" aria-label="Điểm tham quan">
          {HOTSPOT_ORDER.map((k) => (
            <button key={k} className={s.focus === k ? 'on' : ''} onClick={() => s.goTo(k)}>
              <span aria-hidden>{HOTSPOTS[k].icon}</span> {HOTSPOTS[k].label}
            </button>
          ))}
        </nav>
        <div className="actions">
          <button className="action" onClick={() => s.setPanel('incense')}>
            <span aria-hidden>🪔</span> Thắp nhang
          </button>
          <button
            className="action"
            onClick={() => {
              if (s.focus !== 'bell') s.goTo('bell')
              s.ringBell()
            }}
          >
            <span aria-hidden>🔔</span> Thỉnh chuông
          </button>
          <button
            className="action"
            onClick={() => {
              s.goTo('hall')
              s.setPanel('sutra')
            }}
          >
            <span aria-hidden>📿</span> Tụng kinh
          </button>
          <button className="action" onClick={() => s.setPanel('lantern')}>
            <span aria-hidden>🏮</span> Thả hoa đăng
          </button>
          <button className="action" onClick={() => s.setPanel('wish')}>
            <span aria-hidden>🎋</span> Ước nguyện
          </button>
        </div>
      </footer>
    </div>
  )
}
