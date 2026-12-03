// Traditional Sino-Vietnamese transliteration (ancient text, public domain).
export const HEART_SUTRA = {
  title: 'Bát Nhã Ba La Mật Đa Tâm Kinh',
  note: 'Bản phiên âm Hán Việt · mõ gõ theo từng chữ',
  text: `
Ma Ha Bát Nhã Ba La Mật Đa Tâm Kinh.
Quán Tự Tại Bồ Tát, hành thâm Bát Nhã Ba La Mật Đa thời, chiếu kiến ngũ uẩn giai không, độ nhất thiết khổ ách.
Xá Lợi Tử, sắc bất dị không, không bất dị sắc, sắc tức thị không, không tức thị sắc, thọ tưởng hành thức diệc phục như thị.
Xá Lợi Tử, thị chư pháp không tướng, bất sanh bất diệt, bất cấu bất tịnh, bất tăng bất giảm.
Thị cố không trung vô sắc, vô thọ tưởng hành thức, vô nhãn nhĩ tỷ thiệt thân ý, vô sắc thanh hương vị xúc pháp, vô nhãn giới nãi chí vô ý thức giới.
Vô vô minh diệc vô vô minh tận, nãi chí vô lão tử diệc vô lão tử tận, vô khổ tập diệt đạo, vô trí diệc vô đắc.
Dĩ vô sở đắc cố, Bồ Đề Tát Đỏa y Bát Nhã Ba La Mật Đa cố, tâm vô quái ngại, vô quái ngại cố, vô hữu khủng bố, viễn ly điên đảo mộng tưởng, cứu cánh Niết Bàn.
Tam thế chư Phật, y Bát Nhã Ba La Mật Đa cố, đắc A Nậu Đa La Tam Miệu Tam Bồ Đề.
Cố tri Bát Nhã Ba La Mật Đa, thị đại thần chú, thị đại minh chú, thị vô thượng chú, thị vô đẳng đẳng chú, năng trừ nhất thiết khổ, chân thật bất hư.
Cố thuyết Bát Nhã Ba La Mật Đa chú, tức thuyết chú viết:
Yết đế, yết đế, ba la yết đế, ba la tăng yết đế, Bồ Đề tát bà ha.
Ma Ha Bát Nhã Ba La Mật Đa.
`,
}

/** The sutra's lines, split into words (one wooden-fish knock per word). */
export const HEART_SUTRA_LINES = HEART_SUTRA.text
  .split('\n')
  .map((l) => l.trim())
  .filter(Boolean)
  .map((l) => l.split(/\s+/))

/** Every word in order, with its line and its index in the line (the first word of a line is accented). */
export const HEART_SUTRA_WORDS = HEART_SUTRA_LINES.flatMap((words, li) => words.map((w, wi) => ({ w, li, wi })))
