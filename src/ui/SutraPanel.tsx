import { useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from '../store'
import { knockMo, ringBell } from '../lib/audio'
import { setMusicDucked } from '../lib/music'
import { HEART_SUTRA } from '../lib/sutras'
import { clearAction } from '../lib/player'

export function SutraPanel() {
  const close = () => {
    useStore.getState().setPanel(null)
    clearAction()
  }
  const lines = useMemo(() => HEART_SUTRA.text.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => l.split(/\s+/)), [])
  const flat = useMemo(() => lines.flatMap((words, li) => words.map((w, wi) => ({ w, li, wi }))), [lines])
  const [idx, setIdx] = useState(-1)
  const [playing, setPlaying] = useState(false)
  const [bpm, setBpm] = useState(100)
  const active = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    setMusicDucked(playing)
    return () => setMusicDucked(false)
  }, [playing])

  useEffect(() => {
    if (!playing) return
    const id = setInterval(() => {
      setIdx((i) => {
        const n = i + 1
        if (n >= flat.length) {
          setPlaying(false)
          ringBell(0.8)
          return -1
        }
        // knock the wooden fish on every word, accent the first word of each line
        knockMo(flat[n].wi === 0)
        return n
      })
    }, 60000 / bpm)
    return () => clearInterval(id)
  }, [playing, bpm, flat])

  useEffect(() => {
    active.current?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }, [idx])

  const toggle = () => {
    if (!playing && idx < 0) ringBell(0.7)
    setPlaying((p) => !p)
  }

  let counter = -1
  return (
    <div className="sheet" role="dialog" aria-label="Tụng kinh">
      <div className="sheet-head">
        <div>
          <h2>📿 {HEART_SUTRA.title}</h2>
          <p className="muted">{HEART_SUTRA.note}</p>
        </div>
        <button className="close" aria-label="Đóng" onClick={close}>
          ×
        </button>
      </div>
      <div className="sutra">
        {lines.map((words, li) => (
          <p key={li}>
            {words.map((w, wi) => {
              counter++
              const k = counter
              return (
                <span key={wi} ref={k === idx ? active : undefined} className={k === idx ? 'word on' : k < idx ? 'word done' : 'word'}>
                  {w}{' '}
                </span>
              )
            })}
          </p>
        ))}
      </div>
      <div className="sheet-controls">
        <button className="btn-primary" onClick={toggle}>
          {playing ? '⏸ Tạm dừng' : idx >= 0 ? '▶ Tiếp tục' : '▶ Bắt đầu tụng'}
        </button>
        <button
          className="btn-ghost"
          onClick={() => {
            setPlaying(false)
            setIdx(-1)
          }}
        >
          ↺ Từ đầu
        </button>
        <label className="tempo">
          Nhịp mõ
          <input type="range" min={60} max={160} value={bpm} onChange={(e) => setBpm(Number(e.target.value))} />
          <span>{bpm}/phút</span>
        </label>
      </div>
    </div>
  )
}
