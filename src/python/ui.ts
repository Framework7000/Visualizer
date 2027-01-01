// What the program's own window, web page or game looks like at one moment (made by tools/python/libs).
export interface Press { id?: string | number; do: string; value?: unknown; label?: string }
export type Style = Record<string, string | number | undefined>
export interface Widget { id: number; type: string; text?: string; opts: Record<string, unknown>; place?: Record<string, unknown> & { how: 'pack' | 'grid' | 'place' }; kids?: Widget[]; items?: Item[]; value?: unknown; list?: string[] }
export interface Item { id: number; type: string; at: number[]; fill?: string; outline?: string; width?: number; text?: string; font?: string; size?: number; bold?: boolean; anchor?: string; start?: number; extent?: number; smooth?: boolean; img?: string; tags?: string[] }
export interface Part { id: string; type: string; text?: string; label?: string; value?: unknown; list?: string[]; kids?: Part[]; side?: boolean; min?: number; max?: number; step?: number; cols?: string[]; rows?: unknown[][]; weights?: number[]; kind?: string; data?: unknown; level?: number; [k: string]: unknown }
export type Look =
  | { kind: 'tk'; title: string; windows: Widget[]; boxes: { title: string; text: string; icon: string }[]; keys: boolean }
  | { kind: 'web'; title: string; theme: string; parts: Part[] }
  | { kind: 'html'; title: string; url: string; html: string }
  | { kind: 'game'; title: string; w: number; h: number; ops: unknown[][]; images?: Record<string, string> }
