/** One curve of the thread drawing. `id` is the route taken at each split ('' = the trunk, '01' = up then down). */
export interface ThreadPath {
  id: string
  /** where the curve ends */
  x: number
  y: number
  d: string
}

// x position of each level, as a share of the width
const STEPS = [0, 0.17, 0.36, 0.56, 0.78, 1.02]

/** One line that splits level by level until it fills the right edge of a w x h box. Pure: same size, same paths. */
export function threadPaths(w: number, h: number, depth = 5): ThreadPath[] {
  const trunk: ThreadPath = { id: '', x: STEPS[1]! * w, y: h / 2, d: `M0 ${h / 2}H${STEPS[1]! * w}` }
  const out = [trunk]
  const grow = (level: number, index: number, x: number, y: number, id: string) => {
    if (level > depth) return
    const slots = 2 ** (level - 1)
    for (const side of [0, 1]) {
      const j = index * 2 + side
      const spread = (0.98 * (1 - 0.62 ** level)) / (1 - 0.62 ** depth)
      const share = ((j + 0.5) / slots - 0.5) * spread + 0.5 + Math.sin(j * 7 + level * 3) * 0.012
      const X = STEPS[level]! * w
      const Y = share * h
      const bend = (X - x) * 0.52
      const route = id + side
      out.push({ id: route, x: X, y: Y, d: `M${x} ${y}C${x + bend} ${y} ${X - bend} ${Y} ${X} ${Y}` })
      grow(level + 1, j, X, Y, route)
    }
  }
  grow(2, 0, trunk.x, trunk.y, '')
  return out
}
