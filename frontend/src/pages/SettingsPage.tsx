import { useSearchParams } from 'react-router'
import { cn } from '@/lib/utils'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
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
import { Button } from '@/components/ui/button'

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
    <div className="grid gap-4 md:grid-cols-[220px_1fr]">
      <div className="flex gap-1 overflow-x-auto md:flex-col">
        {REF_KINDS.map((k) => (
          <Button key={k.key} onClick={() => setKind(k.key)} variant={kind === k.key ? 'secondary' : 'ghost'} className="shrink-0 justify-start">
            {k.label}
          </Button>
        ))}
      </div>
      <SimpleListTab key={kind} path="/config/references/" extra={{ kind }} />
    </div>
  )
}

type GroupKey = 'process' | 'team' | 'system'
const GROUPS: { key: GroupKey; label: string }[] = [
  { key: 'process', label: 'Sotuv jarayoni' },
  { key: 'team', label: 'Jamoa' },
  { key: 'system', label: 'Tizim' },
]

const TABS: { key: string; label: string; group: GroupKey; el: React.ReactNode }[] = [
  { key: 'stages', label: 'Voronka', group: 'process', el: <StagesTab /> },
  { key: 'fields', label: 'Maydonlar', group: 'process', el: <FieldsTab /> },
  { key: 'references', label: "Ro'yxatlar", group: 'process', el: <ReferencesTab /> },
  { key: 'tags', label: 'Teglar', group: 'process', el: <SimpleListTab path="/config/tags/" /> },
  { key: 'scripts', label: 'Skriptlar', group: 'process', el: <ScriptsTab /> },
  { key: 'task-types', label: 'Vazifa turlari', group: 'process', el: <SimpleListTab path="/config/task-types/" /> },
  { key: 'users', label: 'Xodimlar', group: 'team', el: <UsersTab /> },
  { key: 'general', label: 'Umumiy', group: 'system', el: <GeneralTab /> },
  { key: 'integrations', label: 'Integratsiyalar', group: 'system', el: <IntegrationsTab /> },
  { key: 'templates', label: 'Shartnoma shablonlari', group: 'system', el: <TemplatesTab /> },
]

export function SettingsPage() {
  const [sp, setSp] = useSearchParams()
  const tab = TABS.find((t) => t.key === sp.get('tab')) ?? TABS[0]
  const go = (v: string) => setSp({ tab: v }, { replace: true })
  return (
    <div className="page-container">
      <PageHeader title="Sozlamalar" description="Voronka, maydonlar, xodimlar va integratsiyalar" />
      {/* Telefon va planshet: gorizontal tablar */}
      <Tabs value={tab.key} onValueChange={go} className="mb-4 lg:hidden">
        <TabsList variant="line" className="max-w-full justify-start overflow-x-auto" aria-label="Sozlamalar bo'limi">
          {TABS.map((t) => (
            <TabsTrigger key={t.key} value={t.key} className="flex-none px-3">
              {t.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      <div className="lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-8">
        {/* Keng ekran: guruhli chap navigatsiya */}
        <nav className="hidden lg:block" aria-label="Sozlamalar bo'limi">
          <div className="sticky top-0 space-y-5">
            {GROUPS.map((g) => (
              <div key={g.key}>
                <div className="px-2 pb-1.5 text-xs font-medium text-faint">{g.label}</div>
                <ul className="space-y-0.5">
                  {TABS.filter((t) => t.group === g.key).map((t) => (
                    <li key={t.key}>
                      <button
                        type="button"
                        onClick={() => go(t.key)}
                        aria-current={t.key === tab.key ? 'page' : undefined}
                        className={cn(
                          'flex h-8 w-full items-center rounded-md px-2 text-left text-sm transition-colors duration-150 focus-visible:ring-[3px] focus-visible:ring-ring/70 focus-visible:outline-none',
                          t.key === tab.key ? 'bg-panel-2 font-medium text-text' : 'text-muted hover:bg-panel-2/60 hover:text-text',
                        )}
                      >
                        {t.label}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </nav>
        <div key={tab.key} className="min-w-0">
          <h2 className="mb-4 hidden text-base font-semibold lg:block">{tab.label}</h2>
          {tab.el}
        </div>
      </div>
    </div>
  )
}
