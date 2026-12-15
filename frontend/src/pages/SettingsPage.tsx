import { useSearchParams } from 'react-router'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { PageHeader } from '../components/ui'
import { FieldsTab } from './settings/FieldsTab'
import { GeneralTab } from './settings/GeneralTab'
import { IntegrationsTab } from './settings/IntegrationsTab'
import { ProductsTab } from './settings/ProductsTab'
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

const TABS = [
  { key: 'stages', label: 'Voronka', el: <StagesTab /> },
  { key: 'fields', label: 'Maydonlar', el: <FieldsTab /> },
  { key: 'products', label: 'Mahsulotlar', el: <ProductsTab /> },
  { key: 'references', label: "Ro'yxatlar", el: <ReferencesTab /> },
  { key: 'tags', label: 'Teglar', el: <SimpleListTab path="/config/tags/" /> },
  { key: 'scripts', label: 'Skriptlar', el: <ScriptsTab /> },
  { key: 'task-types', label: 'Vazifa turlari', el: <SimpleListTab path="/config/task-types/" /> },
  { key: 'users', label: 'Xodimlar', el: <UsersTab /> },
  { key: 'general', label: 'Umumiy', el: <GeneralTab /> },
  { key: 'integrations', label: 'Integratsiyalar', el: <IntegrationsTab /> },
  { key: 'templates', label: 'Shartnoma shablonlari', el: <TemplatesTab /> },
]

export function SettingsPage() {
  const [sp, setSp] = useSearchParams()
  const tab = TABS.find((t) => t.key === sp.get('tab')) ?? TABS[0]
  return (
    <div className="p-4 md:p-6">
      <PageHeader title="Sozlamalar" />
      <Tabs value={tab.key} onValueChange={(v) => setSp({ tab: v }, { replace: true })} className="mb-4">
        <TabsList variant="line" className="max-w-full justify-start overflow-x-auto" aria-label="Sozlamalar bo'limi">
          {TABS.map((t) => (
            <TabsTrigger key={t.key} value={t.key} className="flex-none px-3">
              {t.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      <div key={tab.key}>{tab.el}</div>
    </div>
  )
}
