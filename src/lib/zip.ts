// ---- A tiny zip writer (no squeezing, the files are only in memory) ----
const CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0 })
function crc(b: Uint8Array): number {
  let c = 0xffffffff
  for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
export function zip(files: [string, Uint8Array][]): Uint8Array {
  const enc = new TextEncoder()
  const all = files.map(([n, d]) => ({ n: enc.encode(n), d, c: crc(d), at: 0 }))
  const size = all.reduce((s, f) => s + 76 + f.n.length * 2 + f.d.length, 22)
  const out = new Uint8Array(size)
  const v = new DataView(out.buffer)
  let p = 0
  const head = (sig: number, f: (typeof all)[0], dir: boolean) => {
    v.setUint32(p, sig, true)
    let q = p + 4
    if (dir) { v.setUint16(q, 20, true); q += 2 }
    v.setUint16(q, 20, true); v.setUint16(q + 2, 0x800, true)
    v.setUint16(q + 8, 0x5821, true) // a fixed date, 1 January 2024
    v.setUint32(q + 10, f.c, true); v.setUint32(q + 14, f.d.length, true); v.setUint32(q + 18, f.d.length, true)
    v.setUint16(q + 22, f.n.length, true)
    if (dir) v.setUint32(q + 36, f.at, true)
    p += dir ? 46 : 30
    out.set(f.n, p)
    p += f.n.length
  }
  for (const f of all) { f.at = p; head(0x04034b50, f, false); out.set(f.d, p); p += f.d.length }
  const start = p
  for (const f of all) head(0x02014b50, f, true)
  v.setUint32(p, 0x06054b50, true)
  v.setUint16(p + 8, all.length, true); v.setUint16(p + 10, all.length, true)
  v.setUint32(p + 12, p - start, true); v.setUint32(p + 16, start, true)
  return out
}
