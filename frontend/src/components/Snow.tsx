import { useEffect, useRef } from 'react'
import { endWinterIntro, markWinterIntro } from '../lib/winter'
import { cn } from '@/lib/utils'

type Range = readonly [number, number]
interface Preset {
  /** Bitta zarrachaga to'g'ri keladigan maydon (px²) va sonining chegarasi */
  area: number
  count: Range
  size: Range
  speed: Range
  sway: Range
  period: Range
  dark: Range
  light: Range
}

const PRESETS = {
  login: { area: 11_000, count: [30, 160], size: [2.5, 6], speed: [25, 60], sway: [8, 18], period: [4, 8], dark: [0.3, 0.8], light: [0.35, 0.75] },
  intro: { area: 10_000, count: [30, 180], size: [3, 7], speed: [60, 130], sway: [10, 22], period: [3, 6], dark: [0.4, 0.9], light: [0.35, 0.75] },
  // Ish paytida: butun ekranda, lekin siyrakroq va sekin — yozuvni o'qishga xalaqit bermasin
  ambient: { area: 22_000, count: [14, 90], size: [2, 5], speed: [18, 45], sway: [8, 18], period: [5, 9], dark: [0.25, 0.6], light: [0.3, 0.6] },
} satisfies Record<string, Preset>

/** Intro bosqichlari (soniya): paydo bo'lish · yangisi tushmay so'na boshlash · tugash */
const FADE_IN = 0.8
const FADE_FROM = 5.5
const END = 8

const lerp = ([a, b]: Range, k: number) => a + (b - a) * k

/** depth 0..1: kichigi sekin va xira, kattasi tez va yorqin. */
interface Flake { x: number; y: number; depth: number; sway: number; period: number; phase: number }

/** Qor qatlami: bezak, bosishni to'smaydi. ~30 fps; yashirin tabda brauzer rAF'ni o'zi to'xtatadi. */
export function Snow({ preset, className, onDone }: { preset: keyof typeof PRESETS; className?: string; onDone?: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const done = useRef(onDone)
  useEffect(() => { done.current = onDone })

  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const p: Preset = PRESETS[preset]
    const once = preset === 'intro'
    const flakes: Flake[] = []
    let w = 0
    let h = 0
    let color = ''
    let alpha = p.dark
    let frame = 0
    let last = 0
    let time = 0

    const make = (): Flake => ({
      x: Math.random() * w,
      y: Math.random() * h,
      depth: Math.random(),
      sway: lerp(p.sway, Math.random()),
      period: lerp(p.period, Math.random()),
      phase: Math.random() * Math.PI * 2,
    })
    const resize = () => {
      w = canvas.clientWidth
      h = canvas.clientHeight
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      const max = once && w < 768 ? 36 : p.count[1]
      const n = w && h ? Math.min(max, Math.max(p.count[0], Math.round((w * h) / p.area))) : 0
      while (flakes.length < n) flakes.push(make())
      flakes.length = n
    }
    const readTheme = () => {
      color = getComputedStyle(document.documentElement).getPropertyValue('--snow').trim()
      alpha = document.documentElement.dataset.theme === 'light' ? p.light : p.dark
    }
    const draw = (now: number) => {
      frame = requestAnimationFrame(draw)
      if (now - last < 30) return
      const dt = Math.min(now - last, 50) / 1000
      last = now
      time += dt
      if (once && time >= END) {
        cancelAnimationFrame(frame)
        done.current?.()
        return
      }
      const fade = once ? Math.min(1, time / FADE_IN, (END - time) / (END - FADE_FROM)) : Math.min(1, time)
      ctx.clearRect(0, 0, w, h)
      ctx.fillStyle = color
      for (const f of flakes) {
        const r = lerp(p.size, f.depth) / 2
        f.y += lerp(p.speed, f.depth) * dt
        if (f.y > h + r && !(once && time > FADE_FROM)) {
          f.y = -r
          f.x = Math.random() * w
        }
        ctx.globalAlpha = lerp(alpha, f.depth) * fade
        ctx.beginPath()
        ctx.arc(f.x + Math.sin((time / f.period) * Math.PI * 2 + f.phase) * f.sway, f.y, r, 0, Math.PI * 2)
        ctx.fill()
      }
    }

    readTheme()
    resize()
    const size = new ResizeObserver(resize)
    size.observe(canvas)
    const theme = new MutationObserver(readTheme)
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    frame = requestAnimationFrame(draw)
    return () => {
      cancelAnimationFrame(frame)
      size.disconnect()
      theme.disconnect()
    }
  }, [preset])

  return <canvas ref={ref} aria-hidden className={cn('pointer-events-none size-full', className)} />
}

/** Kirgandagi quyuq qor: 8 soniya, bir marta (doimiy siyrak qor ustiga qo'shiladi). */
export function SnowIntro() {
  useEffect(markWinterIntro, [])
  return <Snow preset="intro" className="fixed inset-0 z-45" onDone={endWinterIntro} />
}
