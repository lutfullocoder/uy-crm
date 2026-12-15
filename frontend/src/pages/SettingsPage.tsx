import { useSearchParams } from 'react-router'
import { cn } from '@/lib/utils'
import { SelectField } from '@/components/ui/select-field'
import { FileText, ListChecks, ListTodo, Plug, ScrollText, SlidersHorizontal, Tag, TextCursorInput, Users, Workflow, type LucideIcon } from 'lucide-react'
import { PageHeader } from '../components/ui'
import { FieldsTab } from './settings/FieldsTab'
import { GeneralTab } from './settings/GeneralTab'
import { IntegrationsTab } from './settings/IntegrationsTab'
import { ScriptsTab } from './settings/ScriptsTab'
import { SimpleListTab } from './settings/SimpleListTab'
import { StagesTab } from './settings/StagesTab'
import { TemplatesTab } from './settings/TemplatesTab'
import { UsersTab } from './settings/UsersTab'
import { useState } from 'react'

const REF_KINDS: { key: string; label: string }[] = [
  { key: 'source', label: 'Manbalar' },
  { key: 'refuse_reason', label: 'Rad etish sabablari' },
  { key: 'unqualified_reason', label: 'Sifatsizlik sabablari' },
  { key: 'no_buy_reason', label: 'Sotib olmaslik sabablari' },
  { key: 'buy_reason', label: 'Sotib olish sabablari' },
  { key: 'objection', label: "E'tirozlar" },
  { key: 'cancel_reason', label: 'Bekor qilish sabablari' },
]

function ReferencesTab() {
  const [kind, setKind] = useState('source')
  return (
    <div className="grid gap-4 md:grid-cols-[13rem_minmax(0,1fr)]">
      <div className="flex gap-1 overflow-x-auto md:flex-col md:border-r md:border-line-soft md:pr-3" role="tablist" aria-label="Ro'yxat turi">
        {REF_KINDS.map((k) => (
          <button
            key={k.key}
            type="button"
            role="tab"
            aria-selected={kind === k.key}
            onClick={() => setKind(k.key)}
            className={cn(
              'h-8 shrink-0 rounded-md px-2.5 text-left text-sm whitespace-nowrap transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/70 focus-visible:outline-none',
              kind === k.key ? 'bg-panel-2 font-medium text-text' : 'text-muted hover:bg-panel-2/60 hover:text-text',
            )}
          >
            {k.label}
          </button>
        ))}
      </div>
      <SimpleListTab key={kind} path="/config/references/" extra={{ kind }} withColor={false} />
    </div>
  )
}

type GroupKey = 'process' | 'team' | 'system'
const GROUPS: { key: GroupKey; label: string }[] = [
  { key: 'process', label: 'Sotuv jarayoni' },
  { key: 'team', label: 'Jamoa' },
  { key: 'system', label: 'Tizim' },
]

const TABS: { key: string; label: string; hint: string; icon: LucideIcon; group: GroupKey; el: React.ReactNode }[] = [
  { key: 'stages', label: 'Voronka', hint: "Etaplar tartibi, rangi va o'tish talablari", icon: Workflow, group: 'process', el: <StagesTab /> },
  { key: 'fields', label: 'Maydonlar', hint: "Lid kartasidagi qo'shimcha maydonlar va ularga ruxsat", icon: TextCursorInput, group: 'process', el: <FieldsTab /> },
  { key: 'references', label: "Ro'yxatlar", hint: "Manbalar, sabablar va e'tirozlar", icon: ListChecks, group: 'process', el: <ReferencesTab /> },
  { key: 'tags', label: 'Teglar', hint: 'Lidlarni belgilash uchun teglar', icon: Tag, group: 'process', el: <SimpleListTab path="/config/tags/" /> },
  { key: 'scripts', label: 'Skriptlar', hint: "Operatorlar uchun suhbat skriptlari", icon: ScrollText, group: 'process', el: <ScriptsTab /> },
  { key: 'task-types', label: 'Vazifa turlari', hint: "Qo'ng'iroq, uchrashuv va boshqa vazifa turlari", icon: ListTodo, group: 'process', el: <SimpleListTab path="/config/task-types/" withColor={false} /> },
  { key: 'users', label: 'Xodimlar', hint: "Xodimlar, rollar va lid taqsimoti", icon: Users, group: 'team', el: <UsersTab /> },
  { key: 'general', label: 'Umumiy', hint: 'Kompaniya va modul sozlamalari', icon: SlidersHorizontal, group: 'system', el: <GeneralTab /> },
  { key: 'integrations', label: 'Integratsiyalar', hint: 'Sayt formalari, Facebook va boshqa ulanishlar', icon: Plug, group: 'system', el: <IntegrationsTab /> },
  { key: 'templates', label: 'Shartnoma shablonlari', hint: 'Loyihalar uchun .docx shablonlar', icon: FileText, group: 'system', el: <TemplatesTab /> },
]

export function SettingsPage() {
  const [sp, setSp] = useSearchParams()
  const tab = TABS.find((t) => t.key === sp.get('tab')) ?? TABS[0]
  const go = (v: string) => setSp({ tab: v }, { replace: true })
  const Icon = tab.icon
  return (
    <div className="page-container">
      <PageHeader title="Sozlamalar" />
      <div className="lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-8">
        {/* Keng ekran: guruhli chap navigatsiya */}
        <nav className="hidden lg:block" aria-label="Sozlamalar bo'limi">
          <div className="sticky top-6 rounded-xl border border-line bg-panel p-2">
            {GROUPS.map((g, gi) => (
              <div key={g.key} className={cn(gi > 0 && 'mt-2 border-t border-line-soft pt-2')}>
                <div className="px-2.5 pt-1.5 pb-1 text-xs font-medium text-muted">{g.label}</div>
                <ul className="space-y-px">
                  {TABS.filter((t) => t.group === g.key).map((t) => {
                    const on = t.key === tab.key
                    const ItemIcon = t.icon
                    return (
                      <li key={t.key}>
                        <button
                          type="button"
                          onClick={() => go(t.key)}
                          aria-current={on ? 'page' : undefined}
                          className={cn(
                            'flex h-9 w-full items-center gap-2.5 rounded-md px-2.5 text-left text-sm transition-colors duration-150 focus-visible:ring-[3px] focus-visible:ring-ring/70 focus-visible:outline-none',
                            on ? 'bg-accent-subtle font-medium text-primary-text' : 'text-muted hover:bg-panel-2 hover:text-text',
                          )}
                        >
                          <ItemIcon size={16} strokeWidth={1.75} className="shrink-0" aria-hidden />
                          <span className="truncate">{t.label}</span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </div>
            ))}
          </div>
        </nav>

        {/* Telefon va planshet: bo'lim tanlovi (10 ta tabni yonga surish o'rniga) */}
        <div className="mb-5 lg:hidden">
          <SelectField value={tab.key} onChange={(e) => go(e.target.value)} aria-label="Sozlamalar bo'limi">
            {GROUPS.map((g) =>
              TABS.filter((t) => t.group === g.key).map((t) => (
                <option key={t.key} value={t.key}>{`${g.label} · ${t.label}`}</option>
              )),
            )}
          </SelectField>
        </div>

        <div key={tab.key} className="min-w-0">
          {/* Bo'lim sarlavhasi: belgi, nom va qisqa tavsif */}
          <div className="mb-5 flex items-center gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent-subtle text-primary-text" aria-hidden>
              <Icon size={18} strokeWidth={1.75} />
            </span>
            <div className="min-w-0">
              <h2 className="text-base font-semibold">{tab.label}</h2>
              <p className="text-sm text-muted">{tab.hint}</p>
            </div>
          </div>
          {tab.el}
        </div>
      </div>
    </div>
  )
}
