import { useCallback, useRef, useState, type ReactNode } from 'react'
import { ConfirmContext, type ConfirmFn, type ConfirmOptions } from './confirmContext'
import { Modal } from './ui'

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [opts, setOpts] = useState<ConfirmOptions | null>(null)
  const resolver = useRef<(v: boolean) => void>(undefined)
  const confirm = useCallback<ConfirmFn>((o) => {
    setOpts(o)
    return new Promise<boolean>((res) => {
      resolver.current = res
    })
  }, [])
  const close = (v: boolean) => {
    resolver.current?.(v)
    resolver.current = undefined
    setOpts(null)
  }

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {opts && (
        <Modal title={opts.title} onClose={() => close(false)}>
          {opts.message && <p className="mb-4 text-sm text-muted">{opts.message}</p>}
          <div className="flex justify-end gap-2">
            <button className="btn-outline" onClick={() => close(false)}>Bekor</button>
            <button className={opts.danger ? 'btn-danger' : 'btn-primary'} onClick={() => close(true)} autoFocus>
              {opts.confirmLabel ?? 'Tasdiqlash'}
            </button>
          </div>
        </Modal>
      )}
    </ConfirmContext.Provider>
  )
}
