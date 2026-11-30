import { useMemo } from 'react'
import { useStore } from '../store'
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

  const onEnter = () => {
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
        <button className="btn-primary" onClick={onEnter} disabled={!ready}>
          {ready ? 'Bước vào chùa' : 'Đang chuẩn bị chùa…'}
        </button>
        <p className="intro-hint">Nên dùng tai nghe để nghe tiếng chuông, tiếng mõ và tiếng gió</p>
      </div>
    </div>
  )
}
