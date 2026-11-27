// Vietnamese lunar calendar (UTC+7), based on Ho Ngoc Duc's astronomical algorithm.
const PI = Math.PI
const floor = Math.floor

function jdFromDate(dd: number, mm: number, yy: number) {
  const a = floor((14 - mm) / 12)
  const y = yy + 4800 - a
  const m = mm + 12 * a - 3
  let jd = dd + floor((153 * m + 2) / 5) + 365 * y + floor(y / 4) - floor(y / 100) + floor(y / 400) - 32045
  if (jd < 2299161) jd = dd + floor((153 * m + 2) / 5) + 365 * y + floor(y / 4) - 32083
  return jd
}

function newMoonDay(k: number, tz: number) {
  const T = k / 1236.85, T2 = T * T, T3 = T2 * T, dr = PI / 180
  let jd1 = 2415020.75933 + 29.53058868 * k + 0.0001178 * T2 - 0.000000155 * T3
  jd1 += 0.00033 * Math.sin((166.56 + 132.87 * T - 0.009173 * T2) * dr)
  const M = 359.2242 + 29.10535608 * k - 0.0000333 * T2 - 0.00000347 * T3
  const Mpr = 306.0253 + 385.81691806 * k + 0.0107306 * T2 + 0.00001236 * T3
  const F = 21.2964 + 390.67050646 * k - 0.0016528 * T2 - 0.00000239 * T3
  let C1 = (0.1734 - 0.000393 * T) * Math.sin(M * dr) + 0.0021 * Math.sin(2 * dr * M)
  C1 = C1 - 0.4068 * Math.sin(Mpr * dr) + 0.0161 * Math.sin(dr * 2 * Mpr)
  C1 = C1 - 0.0004 * Math.sin(dr * 3 * Mpr)
  C1 = C1 + 0.0104 * Math.sin(dr * 2 * F) - 0.0051 * Math.sin(dr * (M + Mpr))
  C1 = C1 - 0.0074 * Math.sin(dr * (M - Mpr)) + 0.0004 * Math.sin(dr * (2 * F + M))
  C1 = C1 - 0.0004 * Math.sin(dr * (2 * F - M)) - 0.0006 * Math.sin(dr * (2 * F + Mpr))
  C1 = C1 + 0.001 * Math.sin(dr * (2 * F - Mpr)) + 0.0005 * Math.sin(dr * (2 * Mpr + M))
  const deltat = T < -11
    ? 0.001 + 0.000839 * T + 0.0002261 * T2 - 0.00000845 * T3 - 0.000000081 * T * T3
    : -0.000278 + 0.000265 * T + 0.000262 * T2
  return floor(jd1 + C1 - deltat + 0.5 + tz / 24)
}

function sunLongitude(jdn: number, tz: number) {
  const T = (jdn - 2451545.5 - tz / 24) / 36525, T2 = T * T, dr = PI / 180
  const M = 357.5291 + 35999.0503 * T - 0.0001559 * T2 - 0.00000048 * T * T2
  const L0 = 280.46645 + 36000.76983 * T + 0.0003032 * T2
  let DL = (1.9146 - 0.004817 * T - 0.000014 * T2) * Math.sin(dr * M)
  DL += (0.019993 - 0.000101 * T) * Math.sin(dr * 2 * M) + 0.00029 * Math.sin(dr * 3 * M)
  let L = (L0 + DL) * dr
  L -= PI * 2 * floor(L / (PI * 2))
  return floor((L / PI) * 6)
}

function lunarMonth11(yy: number, tz: number) {
  const off = jdFromDate(31, 12, yy) - 2415021
  const k = floor(off / 29.530588853)
  let nm = newMoonDay(k, tz)
  if (sunLongitude(nm, tz) >= 9) nm = newMoonDay(k - 1, tz)
  return nm
}

function leapMonthOffset(a11: number, tz: number) {
  const k = floor((a11 - 2415021.076998695) / 29.530588853 + 0.5)
  let last = 0
  let i = 1
  let arc = sunLongitude(newMoonDay(k + i, tz), tz)
  do {
    last = arc
    i++
    arc = sunLongitude(newMoonDay(k + i, tz), tz)
  } while (arc !== last && i < 14)
  return i - 1
}

export interface LunarDate { day: number; month: number; year: number; leap: boolean }

export function solarToLunar(date: Date, tz = 7): LunarDate {
  const dd = date.getDate(), mm = date.getMonth() + 1, yy = date.getFullYear()
  const dayNumber = jdFromDate(dd, mm, yy)
  const k = floor((dayNumber - 2415021.076998695) / 29.530588853)
  let monthStart = newMoonDay(k + 1, tz)
  if (monthStart > dayNumber) monthStart = newMoonDay(k, tz)
  let a11 = lunarMonth11(yy, tz)
  let b11 = a11
  let lunarYear: number
  if (a11 >= monthStart) {
    lunarYear = yy
    a11 = lunarMonth11(yy - 1, tz)
  } else {
    lunarYear = yy + 1
    b11 = lunarMonth11(yy + 1, tz)
  }
  const lunarDay = dayNumber - monthStart + 1
  const diff = floor((monthStart - a11) / 29)
  let leap = false
  let lunarMonth = diff + 11
  if (b11 - a11 > 365) {
    const lmd = leapMonthOffset(a11, tz)
    if (diff >= lmd) {
      lunarMonth = diff + 10
      if (diff === lmd) leap = true
    }
  }
  if (lunarMonth > 12) lunarMonth -= 12
  if (lunarMonth >= 11 && diff < 4) lunarYear -= 1
  return { day: lunarDay, month: lunarMonth, year: lunarYear, leap }
}

const CAN = ['Giáp', 'Ất', 'Bính', 'Đinh', 'Mậu', 'Kỷ', 'Canh', 'Tân', 'Nhâm', 'Quý']
const CHI = ['Tý', 'Sửu', 'Dần', 'Mão', 'Thìn', 'Tỵ', 'Ngọ', 'Mùi', 'Thân', 'Dậu', 'Tuất', 'Hợi']

export const canChiYear = (y: number) => `${CAN[(y + 6) % 10]} ${CHI[(y + 8) % 12]}`

export function lunarLabel(l: LunarDate) {
  const d = l.day === 15 ? 'Rằm' : l.day <= 10 ? `Mùng ${l.day}` : `Ngày ${l.day}`
  const m = l.month === 1 ? 'Giêng' : l.month === 12 ? 'Chạp' : `${l.month}`
  return `${d} tháng ${m}${l.leap ? ' (nhuận)' : ''} năm ${canChiYear(l.year)}`
}

/** Notable festivals and observance days in the lunar calendar. */
export function lunarOccasion(l: LunarDate): string | null {
  if (l.month === 1 && l.day <= 3) return 'Tết Nguyên Đán'
  if (l.month === 1 && l.day === 15) return 'Rằm tháng Giêng – Tết Nguyên Tiêu'
  if (l.month === 4 && l.day === 15) return 'Đại lễ Phật Đản'
  if (l.month === 7 && l.day === 15) return 'Lễ Vu Lan báo hiếu'
  if (l.month === 2 && l.day === 19) return 'Vía Quán Thế Âm Bồ Tát'
  if (l.month === 11 && l.day === 17) return 'Vía Phật A Di Đà'
  if (l.day === 1) return 'Ngày sóc – mùng Một'
  if (l.day === 15) return 'Ngày vọng – ngày Rằm'
  return null
}
