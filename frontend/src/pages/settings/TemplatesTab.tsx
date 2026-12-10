import { Download, Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import { downloadFile } from '../../api/client'
import { usePlaceholders, useTemplateMutations, useTemplates } from '../../api/contracts'
import { useProjects } from '../../api/queries'
import { ErrorBox, Skeleton } from '../../components/ui'
import { dateTime } from '../../lib/format'
import { Button } from '@/components/ui/button'
import { NativeSelect } from '@/components/ui/native-select'
import { Input } from '@/components/ui/input'
import { Card } from '@/components/ui/card'

/** Shartnoma shablonlari (.docx): yuklash, almashtirish, o'chirib-yoqish, belgilar ro'yxati. */
export function TemplatesTab() {
  const list = useTemplates()
  const ph = usePlaceholders()
  const projects = useProjects()
  const { upload, toggle } = useTemplateMutations()
  const [dlError, setDlError] = useState<unknown>(null)
  const [name, setName] = useState('')
  const [project, setProject] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const replaceRef = useRef<HTMLInputElement>(null)
  const [replaceId, setReplaceId] = useState<number | null>(null)
  const projectName = (id?: number | null) => (id ? (projects.data?.find((p) => p.id === id)?.name ?? `#${id}`) : 'Hamma loyihalar')

  const create = (e: React.FormEvent) => {
    e.preventDefault()
    const fd = new FormData()
    fd.append('name', name)
    fd.append('file', file!)
    if (project) fd.append('project', project)
    upload.mutate(
      { fd },
      {
        onSuccess: () => {
          setName('')
          setFile(null)
          if (fileRef.current) fileRef.current.value = ''
        },
      },
    )
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
      <div className="space-y-4">
        <Card asChild><form onSubmit={create} className="space-y-4 p-4 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold">Yangi shablon</h3>
            <Button type="button" variant="outline" className="px-2 py-1 text-xs" onClick={() => downloadFile('/contract-templates/default/')}>
              <Download size={13} /> Namuna .docx
            </Button>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input  required placeholder="Nomi" value={name} onChange={(e) => setName(e.target.value)} />
            <NativeSelect  value={project} onChange={(e) => setProject(e.target.value)}>
              <option value="">Hamma loyihalar</option>
              {projects.data?.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </NativeSelect>
          </div>
          <input ref={fileRef} type="file" accept=".docx" required className="block w-full text-sm" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          {upload.isError && <ErrorBox error={upload.error} />}
          <Button  disabled={upload.isPending || !file}>
            <Upload size={15} /> Yuklash
          </Button>
        </form></Card>

        {list.isLoading && <Skeleton lines={3} />}
        {toggle.isError && <ErrorBox error={toggle.error} />}
        {dlError != null && <ErrorBox error={dlError} />}
        <Card className="divide-y divide-line">
          {list.data?.map((t) => (
            <div key={t.id} className={`p-4 text-sm ${t.is_active === false ? 'opacity-50' : ''}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-medium">{t.name}</div>
                  <div className="text-xs text-muted">{projectName(t.project)} · {dateTime(t.updated_at)}</div>
                </div>
                <div className="flex gap-1">
                  {t.file_name && (
                    <Button
 variant="outline" className="px-2 py-1 text-xs"
                      aria-label={`${t.name} shablonini yuklab olish (${t.file_name})`}
                      onClick={() => downloadFile(`/contract-templates/${t.id}/file/`).catch((e) => setDlError(e))}
                    >
                      <Download size={13} /> {t.file_name}
                    </Button>
                  )}
                  <Button variant="outline" className="px-2 py-1 text-xs" onClick={() => { setReplaceId(t.id); replaceRef.current?.click() }}>
                    Faylni almashtirish
                  </Button>
                  <Button variant="ghost" className="px-2 py-1 text-xs" onClick={() => toggle.mutate({ id: t.id, is_active: t.is_active === false })}>
                    {t.is_active === false ? 'Yoqish' : "O'chirish"}
                  </Button>
                </div>
              </div>
              {t.placeholders.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1">
                  {t.placeholders.map((k) => (
                    <code key={k} className="rounded bg-panel-2 px-2 py-1 text-xs">{k}</code>
                  ))}
                </div>
              )}
            </div>
          ))}
          {list.data && !list.data.length && <div className="p-4 text-sm text-muted">Shablon yo'q — namuna shablon ishlatiladi.</div>}
        </Card>
        <input
          ref={replaceRef}
          type="file"
          accept=".docx"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f && replaceId) {
              const fd = new FormData()
              fd.append('file', f)
              upload.mutate({ id: replaceId, fd })
            }
            e.target.value = ''
          }}
        />
      </div>

      <Card className="h-fit p-4 text-sm">
        <h3 className="mb-1 font-semibold">Belgilar</h3>
        <p className="mb-2 text-xs text-muted">
          Word faylda <code>{'{{belgi}}'}</code> ko'rinishida yozing — shartnoma yaratilganda o'rniga ma'lumot qo'yiladi.
        </p>
        <div className="max-h-[60vh] space-y-1 overflow-y-auto">
          {ph.data?.map((p) => (
            <div key={p.key} className="flex justify-between gap-2 text-xs">
              <code className="text-primary-text">{p.key}</code>
              <span className="text-right text-muted">{p.label}</span>
            </div>
          ))}
        </div>
      </Card>
    </div>
  )
}
