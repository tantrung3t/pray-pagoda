export type HotspotKey = 'gate' | 'courtyard' | 'incense' | 'hall' | 'pond' | 'bell'

export interface Hotspot {
  label: string
  icon: string
  target: [number, number, number]
  camera: [number, number, number]
}

export const HOTSPOTS: Record<HotspotKey, Hotspot> = {
  gate: { label: 'Tam quan', icon: '⛩️', target: [0, 2.6, 17], camera: [0, 3.6, 29] },
  courtyard: { label: 'Sân chùa', icon: '🌳', target: [0, 2, -2], camera: [0, 5.5, 14] },
  incense: { label: 'Lư hương', icon: '🪔', target: [0, 1.35, -1.5], camera: [0.4, 2.3, 2.4] },
  hall: { label: 'Chính điện', icon: '🛕', target: [0, 2.8, -15.5], camera: [0, 2.5, -8.7] },
  pond: { label: 'Hồ sen', icon: '🪷', target: [13, -0.2, 3], camera: [7.5, 3.6, 10] },
  bell: { label: 'Lầu chuông', icon: '🔔', target: [-13, 3.4, 2], camera: [-12.2, 3.1, 8.6] },
}

export const HOTSPOT_ORDER: HotspotKey[] = ['gate', 'courtyard', 'incense', 'hall', 'pond', 'bell']
