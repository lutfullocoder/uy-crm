import { useSyncExternalStore } from 'react'

/** Mavsumiy bezak — qish (DESIGN.md §10): 1-dekabr – fevral oxiri, o'chirsa bo'ladi. */
const KEY = 'uycrm.winter'
const INTRO_KEY = 'uycrm.winter.intro'

const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
const today = () => new Date().toDateString()
const listeners = new Set<() => void>()

interface Winter {
  /** Mavsum va harakatga ruxsat bor — o'chirgich ko'rinadi */
  available: boolean
  /** Qor yoqilgan */
  on: boolean
  /** Kirgandagi qor hali ko'rsatilishi kerak (login'dan keyin va kuniga birinchi ochilishda) */
  intro: boolean
}

function read(intro: boolean): Winter {
  const available = [11, 0, 1].includes(new Date().getMonth()) && !reduced.matches
  return { available, on: available && localStorage.getItem(KEY) !== 'off', intro }
}

let state = read(localStorage.getItem(INTRO_KEY) !== today())
function update(intro = state.intro) {
  state = read(intro)
  listeners.forEach((l) => l())
}
reduced.addEventListener('change', () => update())

export const useWinter = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => state,
  )

export function toggleWinter() {
  const next = !state.on
  if (next) localStorage.removeItem(KEY)
  else localStorage.setItem(KEY, 'off')
  update(next)
}

/** Login'dan keyin qor yana bir marta yog'sin. */
export const armWinterIntro = () => update(true)
/** Boshlanishidayoq belgilanadi: shu payt ochilgan yangi tabda takrorlanmasin. */
export const markWinterIntro = () => localStorage.setItem(INTRO_KEY, today())
export const endWinterIntro = () => update(false)
