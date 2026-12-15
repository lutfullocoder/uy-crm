import { useEffect } from 'react'
import { useBlocker } from 'react-router'
import { useConfirm } from '../components/confirmContext'

/**
 * Saqlanmagan o'zgarish bo'lsa: boshqa sahifaga o'tishda tasdiq so'raydi,
 * brauzer yopilsa/yangilansa — brauzerning o'z ogohlantirishi.
 */
export function useUnsavedGuard(dirty: boolean, message = "Kiritilgan o'zgarishlar saqlanmaydi.") {
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && currentLocation.pathname !== nextLocation.pathname)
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
