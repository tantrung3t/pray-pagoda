import { useEffect, useMemo, useState } from 'react'
import { useStore } from '../store'
import { MODELS, useNet } from '../net/store'
import { fetchPresence, goOnline } from '../net/connection'
import { NAME_MAX, cleanName } from '../net/protocol'
import './chat.css'
import { lunarLabel, lunarOccasion, solarToLunar } from '../lib/lunar'
import { ringBell, setMuted, startAmbience } from '../lib/audio'
import { setMusicOn } from '../lib/music'
import { world } from '../lib/world'
import { teleport } from '../lib/player'

export function Intro() {
  const enter = useStore((s) => s.enter)
  const sound = useStore((s) => s.sound)
  const music = useStore((s) => s.music)
  const ready = useStore((s) => s.sceneReady)
  const lunar = useMemo(() => solarToLunar(new Date()), [])
  const occasion = lunarOccasion(lunar)
  // display name for multiplayer, prefilled from the last visit; empty = visit alone
  const [name, setName] = useState(() => useNet.getState().name)
  const online = useNet((s) => s.online)
  const model = useNet((s) => s.model)
  const setModel = useNet((s) => s.setModel)
  const [hasApi, setHasApi] = useState(false)
  useEffect(() => {
    fetchPresence().then((p) => setHasApi(p !== 'none' && p !== null))
  }, [])

  const onEnter = () => {
    if (!ready) return
    // join the other visitors (or stay solo when the name is empty)
    goOnline(cleanName(name))
    // browsers only allow audio after a user gesture
    startAmbience(() => world.night < 0.5)
    setMuted(!sound)
    ringBell(0.8)
    setMusicOn(music, () => world.night > 0.5)
    // the visitor arrives on the path outside the gate
    teleport(0, 24, Math.PI)
    enter()
  }

  return (
    <div className="intro">
      <div className="intro-card">
        <div className="intro-lotus" aria-hidden>🪷</div>
        <h1>Chùa An Lạc</h1>
        <p className="intro-sub">Một góc tĩnh tâm giữa đời thường</p>
        <p className="intro-date">
          {lunarLabel(lunar)}
          {occasion && <span className="badge">{occasion}</span>}
        </p>
        <div className="intro-name">
          <label htmlFor="visitor-name">Tên của bạn</label>
          <input
            id="visitor-name"
            value={name}
            maxLength={NAME_MAX}
            placeholder="Để trống nếu muốn vào một mình"
            autoComplete="nickname"
            enterKeyHint="go"
            onChange={(e) => setName(e.target.value)}
            onBlur={() => setName((n) => cleanName(n))}
            onKeyDown={(e) => {
              if (e.key === 'Enter') onEnter()
            }}
          />
          <small>{cleanName(name) ? 'Những người khác trong chùa sẽ thấy tên này và lời bạn nói' : 'Không có tên: bạn sẽ vãn cảnh chùa một mình'}</small>
        </div>
        <div className="intro-model" role="radiogroup" aria-label="Nhân vật">
          <span>Nhân vật:</span>
          <div className="segmented">
            {MODELS.map((m) => (
              <button key={m.key} role="radio" aria-checked={model === m.key} className={model === m.key ? 'on' : ''} onClick={() => setModel(m.key)}>
                {m.label}
              </button>
            ))}
          </div>
        </div>
        {hasApi && online !== null && (
          <p className="intro-online">
            <span className="dot" aria-hidden>
              ●
            </span>{' '}
            {online > 0 ? `Đang có ${online} người trong chùa` : 'Chưa có ai trong chùa lúc này'}
          </p>
        )}
        <button className="btn-primary" onClick={onEnter} disabled={!ready}>
          {ready ? 'Bước vào chùa' : 'Đang chuẩn bị chùa…'}
        </button>
        <p className="intro-hint">Nên dùng tai nghe để nghe tiếng chuông, tiếng mõ và tiếng gió</p>
      </div>
    </div>
  )
}
