/** Shaxmatka ranglari (TZ): yashil — bo'sh, sariq — bron, qizil — sotilgan, kulrang — sotuvda emas. */
export const UNIT_STATUS: Record<string, { label: string; cls: string; dot: string }> = {
  available: { label: "Bo'sh", cls: 'bg-success text-on-stage hover:brightness-110', dot: 'bg-success' },
  booked: { label: 'Bron', cls: 'bg-warning text-on-stage hover:brightness-110', dot: 'bg-warning' },
  sold: { label: 'Sotilgan', cls: 'bg-danger-solid font-semibold text-white hover:brightness-110', dot: 'bg-danger' },
  not_for_sale: { label: 'Sotuvda emas', cls: 'bg-neutral text-text hover:brightness-110', dot: 'bg-neutral' },
}

export const KIND_LABELS: Record<string, string> = { apartment: 'Kvartira', commercial: 'Tijorat', parking: 'Parking' }

export const RENOVATION_LABELS: Record<string, string> = { shell: 'Qora suvoq', white_box: 'Oq suvoq', renovated: "Ta'mirlangan" }

export const DEAL_STATUS: Record<string, string> = {
  active: 'Faol',
  expired: 'Muddati tugagan',
  cancelled: 'Bekor qilingan',
  converted: "Sotuvga o'tgan",
}
