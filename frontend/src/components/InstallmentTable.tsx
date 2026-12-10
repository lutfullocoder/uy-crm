import { useState } from 'react'
import { useInstallment } from '../api/deals'
import { money } from '../lib/format'
import { Input } from '@/components/ui/input'

/** Bo'lib to'lash kalkulyatori: boshlang'ich to'lov va 12/24/36 oy. */
export function InstallmentTable({ apartmentId, currency }: { apartmentId: number; currency: string }) {
  const [down, setDown] = useState('')
  const [debounced, setDebounced] = useState('')
  const q = useInstallment(apartmentId, debounced)

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <label className="text-xs text-muted" htmlFor={`down-${apartmentId}`}>Boshlang'ich to'lov</label>
        <Input
          id={`down-${apartmentId}`}
          className="w-36 py-1"
          inputMode="decimal"
          placeholder="standart"
          value={down}
          onChange={(e) => setDown(e.target.value)}
          onBlur={() => setDebounced(down)}
          onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), setDebounced(down))}
        />
      </div>
      <table className="w-full text-sm">
        <thead className="text-left text-xs text-muted">
          <tr>
            <th className="py-1 font-medium">Muddat</th>
            <th className="py-1 font-medium">Boshlang'ich</th>
            <th className="py-1 text-right font-medium">Oyiga</th>
          </tr>
        </thead>
        <tbody>
          {q.data?.map((r) => (
            <tr key={r.months} className="border-t border-line">
              <td className="py-2 font-medium">{r.months} oy</td>
              <td className="py-2">
                {money(r.down_payment, currency)} <span className="text-xs text-muted">({Number(r.down_payment_percent)}%)</span>
              </td>
              <td className="py-2 text-right font-semibold">{money(r.monthly, currency)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {q.isError && <div className="text-xs text-danger-text">{q.error.message}</div>}
    </div>
  )
}
