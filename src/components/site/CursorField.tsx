import { useEffect, useRef } from 'react'

const GAP = 34 // distance between dots
const REACH = 180 // how far the cursor is felt
const BRANCHES = 6 // nearest dots that grow a branch to the cursor

/**
 * Background of the public pages: a faint dot field. Dots near the cursor light up and lean toward it, and the nearest
 * ones grow a small branch to it (the logo's shape). Decorative only: it takes no clicks, draws a still field on touch
 * screens and for people who ask for reduced motion, and stops drawing when nothing is changing.
 *
 * The parent needs `relative isolate` so that this sits above its background and below its content.
 */
export function CursorField() {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx || !window.matchMedia) return

    const follows = matchMedia('(pointer: fine)').matches && !matchMedia('(prefers-reduced-motion: reduce)').matches
    let width = 0
    let height = 0
    let frame = 0
    let colors = { dot: '', accent: '', warm: '' }
    const target = { x: 0, y: 0, on: 0 }
    const at = { x: 0, y: 0, on: 0 } // trails the cursor, so movement feels soft

    const readColors = () => {
      const css = getComputedStyle(document.documentElement)
      const read = (name: string) => css.getPropertyValue(name).trim()
      colors = { dot: read('--thread'), accent: read('--accent'), warm: read('--brand-dot') }
    }

    const draw = () => {
      ctx.clearRect(0, 0, width, height)
      const near: { x: number; y: number; d: number }[] = []
      for (let gx = GAP / 2; gx < width; gx += GAP) {
        for (let gy = GAP / 2; gy < height; gy += GAP) {
          const d = Math.hypot(at.x - gx, at.y - gy)
          const pull = d < REACH ? (1 - d / REACH) * at.on : 0
          const x = gx + (at.x - gx) * pull * 0.18
          const y = gy + (at.y - gy) * pull * 0.18
          ctx.globalAlpha = 0.55 + pull * 0.4
          ctx.fillStyle = pull > 0.08 ? colors.accent : colors.dot
          ctx.beginPath()
          ctx.arc(x, y, 1.1 + pull * 1.9, 0, Math.PI * 2)
          ctx.fill()
          if (pull > 0 && d > 24) near.push({ x, y, d })
        }
      }
      near.sort((a, b) => a.d - b.d)
      ctx.lineWidth = 1.25
      ctx.strokeStyle = colors.accent
      near.slice(0, BRANCHES).forEach((n, i) => {
        const fade = (1 - n.d / REACH) * at.on
        const mid = (n.x + at.x) / 2
        ctx.globalAlpha = fade * 0.55
        ctx.beginPath()
        ctx.moveTo(n.x, n.y)
        ctx.bezierCurveTo(mid, n.y, mid, at.y, at.x, at.y)
        ctx.stroke()
        if (i < 2) {
          ctx.globalAlpha = fade
          ctx.fillStyle = colors.warm
          ctx.beginPath()
          ctx.arc(n.x, n.y, 3.2, 0, Math.PI * 2)
          ctx.fill()
        }
      })
      ctx.globalAlpha = 1
    }

    const step = () => {
      at.x += (target.x - at.x) * 0.14
      at.y += (target.y - at.y) * 0.14
      at.on += (target.on - at.on) * 0.08
      draw()
      const settled = Math.abs(target.x - at.x) + Math.abs(target.y - at.y) < 0.5 && Math.abs(target.on - at.on) < 0.01
      frame = settled ? 0 : requestAnimationFrame(step)
    }
    const wake = () => {
      if (!frame) frame = requestAnimationFrame(step)
    }

    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2)
      width = window.innerWidth
      height = window.innerHeight
      canvas.width = width * ratio
      canvas.height = height * ratio
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
      draw()
    }
    const move = (e: PointerEvent) => {
      if (at.on < 0.01) Object.assign(at, { x: e.clientX, y: e.clientY }) // appear where the cursor is, not fly in
      Object.assign(target, { x: e.clientX, y: e.clientY, on: 1 })
      wake()
    }
    const leave = () => {
      target.on = 0
      wake()
    }

    readColors()
    resize()
    const theme = new MutationObserver(() => {
      readColors()
      draw()
    })
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    window.addEventListener('resize', resize)
    if (follows) {
      window.addEventListener('pointermove', move, { passive: true })
      document.documentElement.addEventListener('pointerleave', leave)
    }
    return () => {
      cancelAnimationFrame(frame)
      theme.disconnect()
      window.removeEventListener('resize', resize)
      window.removeEventListener('pointermove', move)
      document.documentElement.removeEventListener('pointerleave', leave)
    }
  }, [])

  return <canvas ref={ref} aria-hidden data-testid="cursor-field" className="pointer-events-none fixed inset-0 -z-10 h-full w-full print:hidden" />
}
