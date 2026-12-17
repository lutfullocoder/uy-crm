import { useEffect } from 'react'
import { useBlocker } from 'react-router'
import { useConfirm } from '../components/confirmContext'

/**
 * Saqlanmagan o'zgarish bo'lsa: boshqa sahifaga o'tishda tasdiq so'raydi,
 * brauzer yopilsa/yangilansa — brauzerning o'z ogohlantirishi.
 */
export function useUnsavedGuard(dirty: boolean, message = "Kiritilgan o'zgarishlar saqlanmaydi.", opts: { search?: boolean } = {}) {
  // `search: true` — bir sahifa ichidagi bo'lim almashuvi (?tab=) ham to'xtatiladi.
  const blocker = useBlocker(
    ({ currentLocation: a, nextLocation: b }) => dirty && (a.pathname !== b.pathname || (!!opts.search && a.search !== b.search)),
  )
  const confirm = useConfirm()

  useEffect(() => {
    if (blocker.state !== 'blocked') return
    let active = true
    confirm({ title: "Sahifadan chiqilsinmi?", message, confirmLabel: 'Chiqish', danger: true }).then((ok) => {
      if (!active) return
      if (ok) blocker.proceed()
      else blocker.reset()
    })
    return () => {
      active = false
    }
  }, [blocker, confirm, message])

  useEffect(() => {
    if (!dirty) return
    const onUnload = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', onUnload)
    return () => window.removeEventListener('beforeunload', onUnload)
  }, [dirty])
}
