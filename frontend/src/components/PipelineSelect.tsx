import { FILTER_SELECT, usePipelineChoice } from '../lib/pipelineChoice'
import { SelectField } from '@/components/ui/select-field'

/** Ish stoli va Hisobotlardagi voronka tanlovi: faol voronka ikkitadan kam bo'lsa ko'rinmaydi. */
export function PipelineSelect({ value, onChange }: { value?: string; onChange: (v: string | undefined) => void }) {
  const { pipelines } = usePipelineChoice(null)
  if (pipelines.length < 2) return null
  return (
    <SelectField className={FILTER_SELECT} value={value ?? ''} onChange={(e) => onChange(e.target.value || undefined)} aria-label="Voronka">
      <option value="">Barcha voronkalar</option>
      {pipelines.map((p) => (
        <option key={p.id} value={p.id}>{p.name}</option>
      ))}
    </SelectField>
  )
}
