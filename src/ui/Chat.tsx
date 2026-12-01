// Chat and presence for multiplayer: a small dock at the bottom left (stacked upwards: presence chip,
// input, log) with the number of people in the room and the ping, a collapsible log of the last messages (this session only) and the input.
// Enter (or 💬 on touch screens) opens the input, Enter sends, Esc closes. All text is rendered as plain
// text by React, never as HTML.
import { useEffect, useRef, useState } from 'react'
import { useNet, type ChatEntry } from '../net/store'
import { sendChat } from '../net/connection'
import { CHAT_MAX, cleanText, textLength } from '../net/protocol'
import { heldKeys } from '../lib/player'
import { useStore } from '../store'
import { useTouchDevice } from './Joystick'
import './chat.css'

const isTyping = (el: EventTarget | null) => {
  const e = el as HTMLElement | null
  return !!e && (e.tagName === 'INPUT' || e.tagName === 'TEXTAREA' || e.tagName === 'SELECT' || e.tagName === 'BUTTON' || e.isContentEditable)
}

const time = (at: number) => new Date(at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })

function LogLine({ e }: { e: ChatEntry }) {
  const muted = useNet((s) => !!s.muted[e.name])
  const toggleMute = useNet((s) => s.toggleMute)
  if (!e.id) return <li className="chat-notice">{e.text}</li>
  if (muted && !e.mine) return null
  return (
    <li className={e.mine ? 'chat-line mine' : 'chat-line'}>
      <span className="chat-time">{time(e.at)}</span>{' '}
      {e.mine ? (
        <b className="chat-name">{e.name}</b>
      ) : (
        <button className="chat-name" title="Tắt tiếng người này" onClick={() => toggleMute(e.name)}>
          {e.name}
        </button>
      )}
      <span className="chat-text">: {e.text}</span>
    </li>
  )
}

export function Chat() {
  const status = useNet((s) => s.status)
  const players = useNet((s) => s.players)
  const rtt = useNet((s) => s.rtt)
  const log = useNet((s) => s.log)
  const chatOpen = useNet((s) => s.chatOpen)
  const logOpen = useNet((s) => s.logOpen)
  const unread = useNet((s) => s.unread)
  const muted = useNet((s) => s.muted)
  const setChatOpen = useNet((s) => s.setChatOpen)
  const setLogOpen = useNet((s) => s.setLogOpen)
  const toggleMute = useNet((s) => s.toggleMute)
  const panel = useStore((s) => s.panel)
  const touch = useTouchDevice()
  const [text, setText] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const online = status === 'online'

  // Enter opens the chat input (not while typing elsewhere or while a panel is open)
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || e.isComposing || isTyping(e.target)) return
      if (useStore.getState().panel !== null || useNet.getState().status !== 'online') return
      e.preventDefault()
      useNet.getState().setChatOpen(true)
    }
    window.addEventListener('keydown', down)
    return () => window.removeEventListener('keydown', down)
  }, [])

  useEffect(() => {
    if (!chatOpen) return
    // stop walking: keys held when the input opened would otherwise keep the player moving
    heldKeys.clear()
    input.current?.focus()
  }, [chatOpen])

  useEffect(() => {
    if (!online && chatOpen) setChatOpen(false)
  }, [online, chatOpen, setChatOpen])

  useEffect(() => {
    const el = list.current
    if (el) el.scrollTop = el.scrollHeight
  }, [log, logOpen])

  if (status === 'solo' || status === 'unavailable') return null

  const count = Object.keys(players).length + 1
  const submit = () => {
    const t = cleanText(text)
    if (textLength(t) > CHAT_MAX) return
    if (t && sendChat(t)) setText('')
    setChatOpen(false)
    input.current?.blur()
  }

  const left = CHAT_MAX - textLength(text)

  return (
    <div className={`chat-dock${touch ? ' touch' : ''}`} hidden={panel !== null}>
      <div className="chat-bar">
        <button
          className="chip chat-presence"
          onClick={() => setLogOpen(!logOpen)}
          aria-expanded={logOpen}
          title={logOpen ? 'Thu gọn khung trò chuyện' : 'Mở khung trò chuyện'}
        >
          <span className={online ? 'dot on' : 'dot'} aria-hidden>
            •
          </span>
          {online ? `${count} người` : status === 'connecting' ? 'Đang kết nối…' : 'Ngoại tuyến · đang thử lại'}
          {online && rtt !== null && <span className="chat-rtt">· {Math.round(rtt)} ms</span>}
          {unread > 0 && !logOpen && <span className="chat-unread">{unread}</span>}
        </button>
        {online && !chatOpen && (
          <button className="chip icon" aria-label="Trò chuyện" title="Trò chuyện (Enter)" onClick={() => setChatOpen(true)}>
            💬
          </button>
        )}
      </div>
      {chatOpen && online && (
        <form
          className="chat-input"
          onSubmit={(e) => {
            e.preventDefault()
            submit()
          }}
        >
          <input
            ref={input}
            value={text}
            maxLength={CHAT_MAX * 2}
            placeholder="Nhập lời chào… (Enter để gửi, Esc để đóng)"
            aria-label="Tin nhắn"
            enterKeyHint="send"
            autoComplete="off"
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              e.stopPropagation()
              if (e.key === 'Escape') {
                setChatOpen(false)
                e.currentTarget.blur()
              }
            }}
            onBlur={() => {
              // tapping the scene closes an empty input
              if (!text.trim()) setChatOpen(false)
            }}
          />
          <span className={left < 0 ? 'chat-count over' : 'chat-count'}>{left}</span>
          <button type="submit" className="chip" disabled={!cleanText(text) || left < 0}>
            Gửi
          </button>
        </form>
      )}
      {logOpen && (
        <div className="chat-panel">
          <ul className="chat-log" ref={list} aria-live="polite">
            {log.length === 0 && <li className="chat-notice">{online ? 'Chưa có tin nhắn. Nhấn Enter hoặc 💬 để chào mọi người.' : 'Chưa kết nối được.'}</li>}
            {log.map((e) => (
              <LogLine key={e.key} e={e} />
            ))}
          </ul>
          {Object.keys(muted).length > 0 && (
            <div className="chat-muted">
              Đã tắt tiếng:{' '}
              {Object.keys(muted).map((n) => (
                <button key={n} onClick={() => toggleMute(n)} title="Bật tiếng lại">
                  {n} ✕
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
