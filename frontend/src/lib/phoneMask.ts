/**
 * Telefon: O'zbekiston raqami "+998 90 123 45 67" ko'rinishida guruhlanadi.
 * Boshqa davlat raqami (+7, +1 …) yozilsa — erkin qoladi (qo'lda kiritish TZ bo'yicha erkin).
 * Qiymat API'ga o'zgarmagan raqamlar bilan ketadi: backend o'zi normallashtiradi.
 */
export function formatPhoneInput(raw: string): string {
  const plus = raw.trim().startsWith('+')
  const d = raw.replace(/\D/g, '')
  if (!d) return plus ? '+' : ''
  // 9 xonali mahalliy raqam yoki 998 bilan boshlangani — UZ maskasi
  const uz = d.startsWith('998') ? d.slice(3) : !plus && d.length <= 9 ? d : null
  if (uz === null) return (plus ? '+' : '') + d
  const p = uz.slice(0, 9)
  const parts = [p.slice(0, 2), p.slice(2, 5), p.slice(5, 7), p.slice(7, 9)].filter(Boolean)
  return ['+998', ...parts].join(' ')
}
