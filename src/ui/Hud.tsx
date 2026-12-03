import { useEffect, useMemo, useState } from 'react'
import { BURN_MS, useStore } from '../store'
import { PLACES } from '../lib/hotspots'
import { zoneById } from '../lib/zones'
import { runAction } from '../lib/activities'
import { clearAction, teleport } from '../lib/player'
import { Joystick, useTouchDevice } from './Joystick'
import { QUALITY, type Quality } from '../lib/quality'
import { BUILD_COMMIT, BUILD_TIME, gpuName } from '../lib/buildInfo'
import { hardReset } from '../lib/updates'
import { lunarLabel, lunarOccasion, solarToLunar } from '../lib/lunar'
import { setMuted } from '../lib/audio'
import { setMusicOn } from '../lib/music'
import type { TimeMode } from '../lib/world'
import { MODELS, useNet } from '../net/store'
import { CreditsPanel } from './CreditsPanel'

const TIME_OPTIONS: { key: TimeMode; label: string; icon: string }[] = [
  { key: 'auto', label: 'Theo giờ thật', icon: '🕰️' },
  { key: 'dawn', label: 'Bình minh', icon: '🌅' },
  { key: 'day', label: 'Ban ngày', icon: '☀️' },
  { key: 'dusk', label: 'Hoàng hôn', icon: '🌇' },
  { key: 'night', label: 'Đêm', icon: '🌙' },
]

const QUALITY_ORDER: Quality[] = ['high', 'medium', 'low']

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
  const model = useNet((n) => n.model)
  const setModel = useNet((n) => n.setModel)
  const [travelOpen, setTravelOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [creditsOpen, setCreditsOpen] = useState(false)
  const touch = useTouchDevice()
  const [fading, setFading] = useState(false)
  const zone = s.nearZone ? zoneById(s.nearZone) : null

  const travel = (x: number, z: number, yaw: number) => {
    setTravelOpen(false)
    setFading(true)
    setTimeout(() => teleport(x, z, yaw), 350)
    setTimeout(() => setFading(false), 800)
  }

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
          <div className="travel">
            <button className={travelOpen ? 'chip icon on' : 'chip icon'} aria-label="Đi nhanh tới" title="Đi nhanh tới" onClick={() => {
                setTravelOpen((o) => !o)
                setSettingsOpen(false)
              }}>
              🗺️
            </button>
            {travelOpen && (
              <div className="travel-menu" role="menu">
                <div className="travel-title">Đi nhanh tới</div>
                {PLACES.map((p) => (
                  <button key={p.key} role="menuitem" onClick={() => travel(p.x, p.z, p.yaw)}>
                    <span aria-hidden>{p.icon}</span> {p.label}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="segmented" role="group" aria-label="Thời gian trong ngày">
            {TIME_OPTIONS.map((o) => (
              <button key={o.key} className={s.timeMode === o.key ? 'on' : ''} title={o.label} aria-label={o.label} onClick={() => s.setTimeMode(o.key)}>
                {o.icon}
              </button>
            ))}
          </div>
          <div className="travel">
            <button
              className={settingsOpen ? 'chip icon on' : 'chip icon'}
              aria-label="Cài đặt"
              title="Cài đặt"
              onClick={() => {
                setSettingsOpen((o) => !o)
                setTravelOpen(false)
              }}
            >
              ⚙️
            </button>
            {settingsOpen && (
              <div className="travel-menu settings-menu" role="menu">
                <div className="travel-title">Chất lượng đồ hoạ</div>
                {QUALITY_ORDER.map((q) => (
                  <button
                    key={q}
                    role="menuitemradio"
                    aria-checked={s.quality === q}
                    className={s.quality === q ? 'on' : ''}
                    onClick={() => {
                      s.setQuality(q)
                      s.showToast(`Chất lượng đồ hoạ: ${QUALITY[q].label}`)
                    }}
                  >
                    <span aria-hidden>{s.quality === q ? '●' : '○'}</span> {QUALITY[q].label}
                  </button>
                ))}
                <div className="travel-title settings-section">Nhân vật</div>
                <div className="segmented settings-model" role="radiogroup" aria-label="Nhân vật">
                  {MODELS.map((m) => (
                    <button
                      key={m.key}
                      role="radio"
                      aria-checked={model === m.key}
                      className={model === m.key ? 'on' : ''}
                      onClick={() => {
                        if (model !== m.key) setModel(m.key)
                      }}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
                <label className="travel-title" htmlFor="lamp-brightness">
                  Độ sáng đèn
                </label>
                <div className="lamp-slider">
                  <span aria-hidden>🏮</span>
                  <input
                    id="lamp-brightness"
                    type="range"
                    min={0.25}
                    max={2}
                    step={0.05}
                    value={Number.isFinite(s.lampBrightness) ? s.lampBrightness : 1}
                    onChange={(e) => s.setLampBrightness(Number(e.target.value))}
                  />
                  <output htmlFor="lamp-brightness">{Math.round((Number.isFinite(s.lampBrightness) ? s.lampBrightness : 1) * 100)}%</output>
                </div>
                <button
                  role="menuitem"
                  className="credits-open"
                  onClick={() => {
                    setSettingsOpen(false)
                    setCreditsOpen(true)
                  }}
                >
                  <span aria-hidden>📜</span> Ghi công
                </button>
                <div className="build-info">
                  <div>
                    Phiên bản {BUILD_COMMIT} · {new Date(BUILD_TIME).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' })}
                  </div>
                  <div>GPU: {gpuName() || 'chưa rõ'}</div>
                </div>
                <button
                  role="menuitem"
                  className="update-now"
                  onClick={() => {
                    s.showToast('Đang tải bản mới nhất…')
                    void hardReset()
                  }}
                >
                  <span aria-hidden>🔄</span> Cập nhật bản mới nhất
                </button>
              </div>
            )}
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
        <div className="chip burning" onClick={() => runAction('incense', 'incense')}>
          🪔 {burning.length} nén nhang đang cháy · còn khoảng {minutesLeft} phút
        </div>
      )}

      {hint && (
        <div className="hint">
          {touch ? 'Kéo cần điều khiển hoặc chạm xuống đất để đi · Vuốt màn hình để xoay camera' : 'Nhấp xuống đất để đi · W A S D hoặc phím mũi tên · Kéo để xoay camera'}
        </div>
      )}
      {touch && s.panel === null && <Joystick />}
      {s.toast && <div className="toast">{s.toast}</div>}
      {fading && <div className="fade" />}
      {creditsOpen && <CreditsPanel onClose={() => setCreditsOpen(false)} />}

      <footer className={touch ? 'hud-bottom with-stick' : 'hud-bottom'} hidden={s.panel !== null}>
        {s.sitting ? (
          <div className="prompt">
            <div className="prompt-title">🧘 Đang ngồi tĩnh tâm</div>
            <div className="prompt-actions">
              <button className="action" onClick={() => clearAction()}>
                Đứng dậy
              </button>
            </div>
          </div>
        ) : (
          zone && (
            <div className="prompt" key={zone.id}>
              <div className="prompt-title">
                <span aria-hidden>{zone.icon}</span> {zone.title}
              </div>
              <div className="prompt-actions">
                {zone.actions.map((a) => (
                  <button key={a.id} className="action" onClick={() => runAction(zone.id, a.id)}>
                    <span aria-hidden>{a.icon}</span> {a.label}
                  </button>
                ))}
              </div>
            </div>
          )
        )}
      </footer>
    </div>
  )
}
