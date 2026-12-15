import { useEffect, useRef, useState } from 'react'
import { useStore } from '../store'
import { knockMo, ringBell } from '../lib/audio'
import { setMusicDucked } from '../lib/music'
import { HEART_SUTRA, HEART_SUTRA_LINES, HEART_SUTRA_WORDS } from '../lib/sutras'
import { clearAction } from '../lib/player'
import { sendEvent } from '../net/connection'

export function SutraPanel() {
  const close = () => {
    useStore.getState().setPanel(null)
    clearAction()
  }
  const lines = HEART_SUTRA_LINES
  const flat = HEART_SUTRA_WORDS
  const [idx, setIdx] = useState(-1)
  const [playing, setPlaying] = useState(false)
  const [bpm, setBpm] = useState(100)
  const active = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    setMusicDucked(playing)
    return () => setMusicDucked(false)
  }, [playing])

  // share the chanting with the room: the others hear the wooden fish at this tempo (a tempo change
  // is sent once the slider rests)
  const idxRef = useRef(idx)
  idxRef.current = idx
  const shared = useRef(false)
  useEffect(() => {
    if (!playing) {
      if (shared.current) sendEvent('chant', { on: false, bpm, w: -1 })
      shared.current = false
      return
    }
    const id = setTimeout(() => {
      shared.current = true
      sendEvent('chant', { on: true, bpm, w: idxRef.current })
    }, shared.current ? 400 : 0)
    return () => clearTimeout(id)
  }, [playing, bpm])
  useEffect(
    () => () => {
      if (shared.current) sendEvent('chant', { on: false, bpm: 100, w: -1 })
    },
    [],
  )

  useEffect(() => {
    if (!playing) return
    // the sounds are played here, not in a state updater (StrictMode runs updaters twice)
    const id = setInterval(() => {
      const n = idxRef.current + 1
      idxRef.current = n < flat.length ? n : -1
      if (n >= flat.length) {
        setIdx(-1)
        setPlaying(false)
        ringBell(0.8)
        return
      }
      // knock the wooden fish on every word, accent the first word of each line
      knockMo(flat[n].wi === 0)
      setIdx(n)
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
