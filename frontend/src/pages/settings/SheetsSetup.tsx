import { Check, Copy, Plus, X } from 'lucide-react'
import { useConfigList } from '../../api/config'
import type { CustomField } from '../../api/types'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { SelectField } from '@/components/ui/select-field'
import { useCopy } from '../../lib/useCopy'
import { FormSection } from './common'
import { appsScript, BASE_TARGETS, type MapRow } from '../../lib/sheets'

export function FieldMapEditor({ rows, onChange }: { rows: MapRow[]; onChange: (rows: MapRow[]) => void }) {
  const fields = useConfigList<CustomField>('/config/fields/')
  const custom = (fields.data ?? []).filter((f) => f.field_type !== 'formula').map((f) => ({ value: `cf:${f.code}`, label: `Maydon: ${f.name}` }))
  const set = (i: number, patch: Partial<MapRow>) => onChange(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)))
  const hasPhone = rows.some((r) => r.target === 'phone' && r.header.trim())
  return (
    <FormSection
      title="Ustunlar"
      hint="Jadvalning 1-qatoridagi sarlavha aynan shunday yozilsin (katta-kichik harf farqi yo'q). Moslanmagan ustunlar lid lentasida ko'rinadi"
    >
      <div className="space-y-2">
        {rows.map((r, i) => (
          <div key={i} className="flex items-center gap-2">
            <Input
              aria-label={`${i + 1}-ustun sarlavhasi`}
              placeholder="Ustun sarlavhasi"
              value={r.header}
              onChange={(e) => set(i, { header: e.target.value })}
              className="min-w-0 flex-1"
            />
            <SelectField aria-label={`${i + 1}-ustun maydoni`} value={r.target} onChange={(e) => set(i, { target: e.target.value })} className="min-w-0 flex-1">
              {[...BASE_TARGETS, ...custom].map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </SelectField>
            <Button type="button" variant="ghost" size="icon-sm" aria-label={`${i + 1}-ustunni olib tashlash`} onClick={() => onChange(rows.filter((_, j) => j !== i))} disabled={rows.length === 1}>
              <X size={14} />
            </Button>
          </div>
        ))}
      </div>
      <Button type="button" variant="outline" size="sm" onClick={() => onChange([...rows, { header: '', target: 'comment' }])}>
        <Plus /> Ustun qo'shish
      </Button>
      {!hasPhone && <p className="text-xs text-danger-text">Telefon ustunini tanlang — usiz lid yaratilmaydi.</p>}
    </FormSection>
  )
}

export function AppsScriptSection({ url }: { url: string }) {
  const { copied, copy } = useCopy()
  const code = appsScript(url)
  return (
    <FormSection title="Jadvalga ulash" hint="Bir marta sozlanadi — keyin yangi qatorlar har 5 daqiqada (Google Form bo'lsa darhol) lid bo'lib tushadi">
      <ol className="list-decimal space-y-1 pl-4 text-sm text-muted">
        <li>Google Sheets'da jadvalni oching: <span className="text-text">Kengaytmalar → Apps Script</span>.</li>
        <li>Quyidagi kodni nusxalab, u yerdagi kod o'rniga qo'ying va saqlang.</li>
        <li>Yuqoridan <span className="font-mono text-text">crmInstall</span> ni tanlab <span className="text-text">Ishga tushirish</span> ni bosing va Google ruxsatini bering.</li>
      </ol>
      <div className="relative">
        <pre className="max-h-56 overflow-auto rounded-lg border border-line bg-panel-2 p-3 pr-12 font-mono text-xs leading-relaxed">{code}</pre>
        <Button type="button" size="icon-sm" variant="outline" className="absolute top-2 right-2" aria-label="Skriptdan nusxa olish" title="Nusxa olish" onClick={() => copy('script', code)}>
          {copied === 'script' ? <Check className="text-success-text" /> : <Copy />}
        </Button>
      </div>
      <p className="text-xs text-muted">Faqat yangi qatorlar yuboriladi; eski qatorlar ham kerak bo'lsa, kodda <span className="font-mono">SEND_EXISTING = true</span> qiling. Bir qator ikki marta lid bo'lmaydi. Token yangilansa — kodni qayta nusxalang.</p>
    </FormSection>
  )
}
