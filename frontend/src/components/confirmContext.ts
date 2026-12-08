import { createContext, useContext } from 'react'

export interface ConfirmOptions {
  title: string
  /** Nima bo'ladi va qaytarib bo'ladimi. */
  message?: string
  confirmLabel?: string
  danger?: boolean
}

export type ConfirmFn = (o: ConfirmOptions) => Promise<boolean>
export const ConfirmContext = createContext<ConfirmFn>(() => Promise.resolve(false))

/** window.confirm o'rniga: `if (await confirm({...})) ...` */
export const useConfirm = () => useContext(ConfirmContext)
