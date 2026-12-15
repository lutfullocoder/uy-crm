import { Home, KeyRound, Package } from 'lucide-react'
import { useState } from 'react'
import { useBookings, useProducts, useSales } from '../../api/deals'
import { useRealtyEnabled } from '../../api/config'
import { useAuth } from '../../auth/AuthContext'
import { DealActions } from '../../components/DealActions'
import { DealDialog } from '../../components/DealDialog'
import { ProductSaleDialog } from '../../components/ProductSaleDialog'
import { dateTime, money } from '../../lib/format'
import { DEAL_STATUS } from '../../lib/realty'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'

/** Lid kartasidagi sotuvlar (mahsulot yoki kvartira) va bronlar. */
export function DealsCard({ leadId }: { leadId: number }) {
  const { hasRole } = useAuth()
  const canSell = hasRole('rop', 'office_manager')
  const bookings = useBookings({ lead: leadId })
  const sales = useSales({ lead: leadId })
  const products = useProducts()
  const hasProducts = !!products.data?.length
  const realty = useRealtyEnabled()
  const [dialog, setDialog] = useState<'bookings' | 'sales' | 'product' | null>(null)
  const empty = !bookings.data?.length && !sales.data?.length

  return (
    <Card className="p-4">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-sm font-semibold">Sotuv</h3>
        {canSell && (
          <div className="flex gap-1">
            {hasProducts && (
              <Button variant="outline" className="px-2 py-1 text-xs" onClick={() => setDialog('product')}>
                <Package size={13} /> Mahsulot
              </Button>
            )}
            {realty && (
              <>
                <Button variant="outline" className="px-2 py-1 text-xs" onClick={() => setDialog('bookings')}>
                  <KeyRound size={13} /> Bron
                </Button>
                <Button variant="outline" className="px-2 py-1 text-xs" onClick={() => setDialog('sales')}>
                  <Home size={13} /> Kvartira
                </Button>
              </>
            )}
          </div>
        )}
      </div>
      <div className="space-y-2">
        {sales.data?.map((s) => (
          <div key={`s${s.id}`} className={`rounded-lg border p-2 text-sm ${s.status === 'active' ? 'border-danger/40 bg-danger/15' : 'border-line'}`}>
            <div className="flex justify-between gap-2">
              <span className="min-w-0 truncate font-medium">
                Sotuv · {s.apartment ? `№${s.apartment.number}` : s.product?.name}
              </span>
              <span className="shrink-0 text-xs text-muted">{DEAL_STATUS[s.status ?? ''] ?? s.status}</span>
            </div>
            {s.apartment && (
              <div className="text-xs text-muted">
                {s.apartment.building_name}, {s.apartment.floor}-qavat, {s.apartment.rooms} xona, {s.apartment.area} m²
              </div>
            )}
            <div className="mt-1">
              <b>{money(s.price, s.currency)}</b>
              {Number(s.discount_percent) > 0 && <span className="text-xs text-muted"> (chegirma {Number(s.discount_percent)}%)</span>}
            </div>
            <DealActions kind="sales" deal={s} />
          </div>
        ))}
        {bookings.data?.map((b) => (
          <div key={`b${b.id}`} className={`rounded-lg border p-2 text-sm ${b.status === 'active' ? 'border-warning/40 bg-warning/15' : 'border-line'}`}>
            <div className="flex justify-between gap-2">
              <span className="font-medium">Bron · №{b.apartment.number}</span>
              <span className="text-xs text-muted">{DEAL_STATUS[b.status ?? ''] ?? b.status}</span>
            </div>
            <div className="text-xs text-muted">
              {b.apartment.building_name}, {b.apartment.floor}-qavat · {money(b.amount, b.currency)}
            </div>
            {b.status === 'active' && <div className="text-xs text-warning-text">Tugaydi: {dateTime(b.expires_at)}</div>}
            <DealActions kind="bookings" deal={b} />
          </div>
        ))}
        {bookings.data && sales.data && empty && <div className="text-xs text-muted">Hali sotuv yo'q</div>}
      </div>
      {dialog === 'product' && <ProductSaleDialog leadId={leadId} onClose={() => setDialog(null)} />}
      {(dialog === 'bookings' || dialog === 'sales') && <DealDialog kind={dialog} leadId={leadId} onClose={() => setDialog(null)} />}
    </Card>
  )
}
