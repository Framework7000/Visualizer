// Chooses letter size and columns so all printed lines are on screen at once, with no scrolling.
export interface Fit { line: number; cols: number; rows: number; fits: boolean }
const GAP = 30
export const PREFIX = 2.3 // the ">" and its space, in letters

export function rowsOf(lines: string[], width: number, line: number, cols: number): number {
  const letter = line * 0.607 * 0.6
  const room = Math.max(4, Math.floor((width - (cols - 1) * GAP) / cols / letter - PREFIX))
  return lines.reduce((n, l) => n + Math.max(1, Math.ceil(l.length / room)), 0)
}

export function fitOutput(lines: string[], width: number, height: number, smallest = 10): Fit {
  const longest = Math.max(1, ...lines.map((l) => l.length))
  const tries: [number, number][] = [
    ...[28, 25, 22, 20].map((l) => [l, 1] as [number, number]),
    ...[2, 3, 4].flatMap((c) => [22, 20, 18].map((l) => [l, c] as [number, number])),
    ...[16, 14, 12, 10].flatMap((l) => [1, 2, 3, 4, 5, 6, 8, 10].map((c) => [l, c] as [number, number])),
  ]
  for (const [line, cols] of tries) {
    if (line < smallest) break
    const letter = line * 0.607 * 0.6
    // Side by side only when the lines stay whole.
    if (cols > 1 && (width - (cols - 1) * GAP) / cols < (longest + PREFIX) * letter) continue
    const rows = rowsOf(lines, width, line, cols)
    if (rows <= Math.floor(height / line) * cols) return { line, cols, rows, fits: true }
  }
  // Too much to read at once: keep the letters big and follow the newest lines.
  const line = smallest > 12 ? 22 : 14
  return { line, cols: 1, rows: rowsOf(lines, width, line, 1), fits: false }
}
