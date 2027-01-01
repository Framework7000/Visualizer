// Draws what a pygame program put on its screen. See tools/python/libs/pygame.py for the commands.
type Op = unknown[]
const pics = new Map<string, HTMLImageElement>()
function picture(data: string, redo: () => void) {
  let im = pics.get(data)
  if (!im) { im = new Image(); im.onload = redo; im.src = 'data:image/png;base64,' + data; if (pics.size > 300) pics.clear(); pics.set(data, im) }
  return im.complete && im.naturalWidth ? im : null
}
export function paint(g: CanvasRenderingContext2D, ops: Op[], redo: () => void) {
  for (const o of ops) {
    const c = o[1] as string
    const end = (width: number) => { if (width > 0) { g.strokeStyle = c; g.lineWidth = width; g.stroke() } else { g.fillStyle = c; g.fill() } }
    switch (o[0]) {
      case 'rect': {
        const [x, y, w, h, line, round] = o.slice(2) as [number, number, number, number, number, number | number[]]
        g.beginPath()
        if (round && round !== 0) g.roundRect(x + line / 2, y + line / 2, w - line, h - line, round)
        else if (!line) { g.fillStyle = c; g.fillRect(x, y, w, h); break } else g.rect(x + line / 2, y + line / 2, w - line, h - line)
        end(line); break
      }
      case 'circle': { const [x, y, r, line] = o.slice(2) as number[]; g.beginPath(); g.arc(x, y, Math.max(0, r - line / 2), 0, 7); end(line); break }
      case 'path': { const [pts, line, shut] = o.slice(2) as [number[][], number, boolean]; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); if (shut) g.closePath(); g.lineJoin = g.lineCap = 'round'; end(line); break }
      case 'oval': { const [x, y, w, h, line, a, b] = o.slice(2) as number[]; g.beginPath(); g.ellipse(x + w / 2, y + h / 2, Math.max(0, w / 2 - line / 2), Math.max(0, h / 2 - line / 2), 0, a || b ? -b : 0, a || b ? -a : 7); end(line); break }
      case 'text': { const [s, x, y, size, room, bold, mono, lean] = o.slice(2) as [string, number, number, number, number, boolean, boolean, boolean]; g.fillStyle = c; g.textBaseline = 'middle'; g.font = `${lean ? 'italic ' : ''}${bold ? 700 : 500} ${size}px ${mono ? 'ui-monospace, Menlo, monospace' : 'Arial, Helvetica, sans-serif'}`; g.fillText(s, x, y, room); break }
      case 'png': { const im = picture(c, redo), [x, y, w, h] = o.slice(2) as number[]; if (im) g.drawImage(im, x, y, w, h); break }
      case 'put': {
        const [, x, y, ink, part] = o as [string, number, number, [string, number, number, string | null, Op[], number, [string, ...number[]] | null], number[] | null]
        const [, w, h, solid, inner, alpha, look] = ink
        g.save(); g.translate(x, y); g.globalAlpha *= alpha
        if (part) { g.beginPath(); g.rect(0, 0, part[2], part[3]); g.clip(); g.translate(-part[0], -part[1]) }
        if (look?.[0] === 'size') { const [, sx, sy] = look as [string, number, number]; g.translate(sx < 0 ? -sx * w : 0, sy < 0 ? -sy * h : 0); g.scale(sx, sy) }
        if (look?.[0] === 'turn') { const [, a, cx, cy] = look as [string, number, number, number]; g.translate(cx, cy); g.rotate(a * Math.PI / 180); g.translate(-w / 2, -h / 2) }
        g.beginPath(); g.rect(0, 0, w, h); g.clip()
        if (solid) { g.fillStyle = solid; g.fillRect(0, 0, w, h) }
        paint(g, inner, redo); g.restore()
      }
    }
  }
}
