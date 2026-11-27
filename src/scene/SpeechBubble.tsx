import { Html } from '@react-three/drei'

/** Speech bubble floating above an object in the 3D scene. */
export function SpeechBubble({ text, position, onClose }: { text: string | null; position: [number, number, number]; onClose?: () => void }) {
  if (!text) return null
  return (
    <Html position={position} center zIndexRange={[20, 0]} style={{ pointerEvents: 'auto' }}>
      <div className="bubble" onClick={onClose}>
        {text}
      </div>
    </Html>
  )
}
