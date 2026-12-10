import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ImagePlus } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { api, apiBlob } from '../../api/client'
import { useApartment, useBookings, useSales } from '../../api/deals'
import type { Apartment, ChessDeal, ChessUnit } from '../../api/types'
import { useAuth } from '../../auth/AuthContext'
import { DealActions } from '../../components/DealActions'
import { DealDialog } from '../../components/DealDialog'
import { InstallmentTable } from '../../components/InstallmentTable'
import { ErrorBox, Modal, Spinner } from '../../components/ui'
import { dateOnly, dateTime, money } from '../../lib/format'
import { KIND_LABELS, RENOVATION_LABELS, UNIT_STATUS } from '../../lib/realty'
import { Button, buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { NativeSelect } from '@/components/ui/native-select'
import { Input } from '@/components/ui/input'

/** Planirovka rasmi avtorizatsiya bilan yuklanadi (img src ga token qo'yib bo'lmaydi). */
function Layout({ apt }: { apt: Apartment }) {
  const [src, setSrc] = useState<string | null>(null)
  const [err, setErr] = useState(false)
  useEffect(() => {
    if (!apt.layout_url) return
    let url: string | null = null
    let alive = true
    apiBlob(`/realty/apartments/${apt.id}/layout/`)
      .then(({ blob }) => {
        url = URL.createObjectURL(blob)
        if (alive) setSrc(url)
      })
      .catch(() => alive && setErr(true))
    return () => {
      alive = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [apt.id, apt.layout_url])
  if (!apt.layout_url) return null
  if (err) return <div className="text-xs text-danger-text">Planirovka yuklanmadi</div>
  return src ? (
    <a href={src} target="_blank" rel="noreferrer">
      <img src={src} alt={`№${apt.number} planirovkasi`} className="max-h-72 w-full rounded-lg border border-line object-contain" />
    </a>
  ) : (
    <Spinner />
  )
}

function RopEdit({ apt }: { apt: Apartment }) {
  const qc = useQueryClient()
  const [price, setPrice] = useState(apt.price_per_m2)
  const [status, setStatus] = useState(apt.status ?? 'available')
  const save = useMutation({
    mutationFn: (body: Record<string, unknown>) => api<Apartment>(`/realty/apartments/${apt.id}/`, { method: 'PATCH', body }),
    onSuccess: () => ['apartment', 'chessboard', 'buildings'].forEach((k) => qc.invalidateQueries({ queryKey: [k] })),
  })
  const upload = useMutation({
    mutationFn: (file: File) => {
      const fd = new FormData()
      fd.append('file', file)
      return api<Apartment>(`/realty/apartments/${apt.id}/layout/`, { method: 'POST', body: fd })
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['apartment', apt.id] }),
  })
  return (
    <details className="rounded-lg border border-line p-4 text-sm">
      <summary className="cursor-pointer text-xs font-medium text-muted">Tahrirlash (ROP)</summary>
      <form
        className="mt-2 space-y-2"
        onSubmit={(e: FormEvent) => {
          e.preventDefault()
          save.mutate({ price_per_m2: price, status, total_price: (Number(price) * Number(apt.area)).toFixed(2) })
        }}
      >
        <div className="grid grid-cols-2 gap-2">
          <label className="text-xs text-muted">
            1 m² narxi
            <Input className="mt-1" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} />
          </label>
          <label className="text-xs text-muted">
            Holat
            <NativeSelect className="mt-1" value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
              <option value="available">Bo'sh</option>
              <option value="not_for_sale">Sotuvda emas</option>
            </NativeSelect>
          </label>
        </div>
        {save.isError && <ErrorBox error={save.error} />}
        <div className="flex flex-wrap items-center gap-2">
          <Button  disabled={save.isPending}>Saqlash</Button>
          <label data-slot="button" className={cn(buttonVariants({ variant: 'outline' }), 'cursor-pointer')}>
            <ImagePlus size={16} /> {upload.isPending ? 'Yuklanmoqda…' : 'Planirovka yuklash'}
            <input type="file" accept="image/*,application/pdf" className="hidden" onChange={(e) => e.target.files?.[0] && upload.mutate(e.target.files[0])} />
          </label>
        </div>
        {upload.isError && <ErrorBox error={upload.error} />}
      </form>
    </details>
  )
}

/** Katakdagi bron/sotuv qisqacha. `can_open=false` bo'lsa mijoz ismi ko'rsatilmaydi (begona lid). */
function DealInfo({ deal }: { deal: ChessDeal }) {
  const booked = deal.type === 'booking'
  return (
    <div className={`rounded-lg border p-2 text-sm ${booked ? 'border-warning/40 bg-warning/15' : 'border-danger/40 bg-danger/15'}`}>
      {booked ? 'Bron' : 'Sotilgan'}:{' '}
      {deal.can_open && deal.lead_id ? (
        <Link to={`/leads/${deal.lead_id}`} className="font-medium text-primary-text hover:underline">
          {deal.contact_name || `Lid #${deal.lead_id}`}
        </Link>
      ) : (
        <span className="text-muted">boshqa xodimning mijozi</span>
      )}
      {deal.expires_at && <div className="text-xs text-muted">Bron tugaydi: {dateTime(deal.expires_at)}</div>}
    </div>
  )
}

export function ApartmentCard({ unit, onClose }: { unit: ChessUnit; onClose: () => void }) {
  const { hasRole } = useAuth()
  const canSell = hasRole('rop', 'office_manager')
  const apt = useApartment(unit.id)
  const bookings = useBookings({ apartment: unit.id, status: 'active' })
  const sales = useSales({ apartment: unit.id, status: 'active' })
  const [deal, setDeal] = useState<'bookings' | 'sales' | null>(null)
  const a = apt.data
  const status = a?.status ?? unit.status
  // Begona lid: ism va bron/sotuv tafsilotlari ko'rsatilmaydi.
  const hidden = unit.deal?.can_open === false

  return (
    <>
      <Modal title={`Kvartira №${unit.number}`} onClose={onClose} wide>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-4">
            <dl className="grid grid-cols-2 gap-y-2 text-sm">
              <dt className="text-muted">Holat</dt>
              <dd className="flex items-center gap-2 font-medium">
                <span className={`h-2.5 w-2.5 rounded-full ${UNIT_STATUS[status]?.dot}`} />
                {UNIT_STATUS[status]?.label ?? status}
              </dd>
              {a && (
                <>
                  <dt className="text-muted">Blok / qavat</dt>
                  <dd className="font-medium">{a.building_name}, {a.floor}-qavat{a.entrance_number ? `, ${a.entrance_number}-podyezd` : ''}</dd>
                </>
              )}
              <dt className="text-muted">Turi</dt>
              <dd className="font-medium">{KIND_LABELS[unit.kind] ?? unit.kind}</dd>
              <dt className="text-muted">Xonalar / maydon</dt>
              <dd className="font-medium">{unit.rooms} xona · {unit.area} m²</dd>
              {a && (
                <>
                  <dt className="text-muted">1 m² narxi</dt>
                  <dd className="font-medium">{money(a.price_per_m2, a.currency)}</dd>
                </>
              )}
              <dt className="text-muted">Umumiy narx</dt>
              <dd className="text-base font-semibold">{money(a?.total_price ?? unit.total_price, unit.currency)}</dd>
              {a?.renovation && (
                <>
                  <dt className="text-muted">Ta'mir</dt>
                  <dd className="font-medium">{RENOVATION_LABELS[a.renovation] ?? a.renovation}</dd>
                </>
              )}
              {a?.delivery_date && (
                <>
                  <dt className="text-muted">Topshirish</dt>
                  <dd className="font-medium">{dateOnly(a.delivery_date)}</dd>
                </>
              )}
            </dl>

            {unit.deal && (!unit.deal.can_open || (!bookings.data?.length && !sales.data?.length)) && <DealInfo deal={unit.deal} />}
            {!hidden && bookings.data?.map((b) => (
              <div key={b.id} className="rounded-lg border border-warning/40 bg-warning/15 p-2 text-sm">
                <div>
                  Bron: <Link to={`/leads/${b.lead}`} className="font-medium text-primary-text hover:underline">{b.lead_name || `Lid #${b.lead}`}</Link>
                </div>
                <div className="text-xs text-muted">{money(b.amount, b.currency)} · tugaydi {dateTime(b.expires_at)} · {b.created_by?.full_name}</div>
                <DealActions kind="bookings" deal={b} />
              </div>
            ))}
            {!hidden && sales.data?.map((s) => (
              <div key={s.id} className="rounded-lg border border-danger/40 bg-danger/15 p-2 text-sm">
                <div>
                  Sotilgan: <Link to={`/leads/${s.lead}`} className="font-medium text-primary-text hover:underline">{s.lead_name || `Lid #${s.lead}`}</Link>
                </div>
                <div className="text-xs text-muted">{money(s.price, s.currency)} · {dateTime(s.created_at)}</div>
                <DealActions kind="sales" deal={s} />
              </div>
            ))}

            {canSell && (status === 'available' || status === 'booked') && (
              <div className="flex gap-2">
                {status === 'available' && <Button variant="outline" className="flex-1" onClick={() => setDeal('bookings')}>Bron qilish</Button>}
                <Button className="flex-1" onClick={() => setDeal('sales')}>Sotish</Button>
              </div>
            )}
            {a && hasRole('rop') && <RopEdit apt={a} />}
          </div>
          <div className="space-y-4">
            {a && <Layout apt={a} />}
            <div className="rounded-lg border border-line p-4">
              <h3 className="mb-2 text-sm font-semibold">Bo'lib to'lash</h3>
              <InstallmentTable apartmentId={unit.id} currency={unit.currency} />
            </div>
          </div>
        </div>
      </Modal>
      {deal && <DealDialog kind={deal} initialUnit={unit} onClose={() => setDeal(null)} />}
    </>
  )
}
