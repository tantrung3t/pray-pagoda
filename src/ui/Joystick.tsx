import { useEffect, useRef, useState } from 'react'
import { joystick } from '../lib/player'

const RADIUS = 46 // how far the knob can travel, in px

/** On-screen thumbstick for touch devices. */
export function Joystick() {
  const base = useRef<HTMLDivElement>(null)
  const pointer = useRef<number | null>(null)
  const [knob, setKnob] = useState({ x: 0, y: 0 })

  // never leave the player walking if the stick unmounts mid-drag
  useEffect(() => () => reset(), [])

  function reset() {
    pointer.current = null
    joystick.x = 0
    joystick.y = 0
    joystick.active = false
    setKnob({ x: 0, y: 0 })
  }

  function update(clientX: number, clientY: number) {
    const r = base.current!.getBoundingClientRect()
    let dx = clientX - (r.left + r.width / 2)
    let dy = clientY - (r.top + r.height / 2)
    const d = Math.hypot(dx, dy)
    if (d > RADIUS) {
      dx = (dx / d) * RADIUS
      dy = (dy / d) * RADIUS
    }
    joystick.x = dx / RADIUS
    joystick.y = -dy / RADIUS // screen up = walk forward
    joystick.active = true
    setKnob({ x: dx, y: dy })
  }

  return (
    <div
      ref={base}
      className="joystick"
      role="application"
      aria-label="Cần điều khiển: kéo để di chuyển"
      onPointerDown={(e) => {
        if (pointer.current !== null) return
        pointer.current = e.pointerId
        e.currentTarget.setPointerCapture(e.pointerId)
        update(e.clientX, e.clientY)
      }}
      onPointerMove={(e) => {
        if (e.pointerId === pointer.current) update(e.clientX, e.clientY)
      }}
      onPointerUp={(e) => {
        if (e.pointerId === pointer.current) reset()
      }}
      onPointerCancel={(e) => {
        if (e.pointerId === pointer.current) reset()
      }}
    >
      <div className="joystick-knob" style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }} />
    </div>
  )
}

/** True on phones and tablets (primary pointer is a finger). */
export function useTouchDevice() {
  const query = '(pointer: coarse)'
  const [touch, setTouch] = useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches)
  useEffect(() => {
    const mq = window.matchMedia(query)
    const on = () => setTouch(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return touch
}
