// Shared types for the tiny beginner language that powers GradeNext.
//
// The language is a small, safe subset of Python that is friendly for
// young learners: variables, numbers, strings, lists, print, if/elif/else,
// while and for loops, and a handful of built-in helpers.

export type Value = number | string | boolean | null | Value[] | DictValue | ObjValue

// Anything else real Python can make: dates, fractions, huge numbers, tables of data.
export interface ObjValue {
  __kind__: 'obj'
  typeName: string
  text: string
  table?: { cols: string[]; rows: string[][]; more: number }
}

// The learner's own objects, and which ones they point to.
export type Heap = Record<string, { typeName: string; entries: [string, Value | { ref: number; typeName: string }][] }>

// A Python dict, kept structured so the UI can show key → value chips.
export interface DictValue {
  __kind__: 'dict'
  entries: [string, Value][]
  keys?: Value[] // original (unformatted) keys, used by the Learn engine
  typeName?: string // set for class instances, e.g. "Dog"
  id?: number // which object this is, for class instances
}

export function isDict(v: Value): v is DictValue {
  return typeof v === 'object' && v !== null && !Array.isArray(v) && (v as DictValue).__kind__ === 'dict'
}

export function isObj(v: Value | undefined): v is ObjValue {
  return typeof v === 'object' && v !== null && !Array.isArray(v) && (v as ObjValue).__kind__ === 'obj'
}

// A single access to a list element during a step. Used to highlight
// which cells were touched (and how) while animating the visualisation.
export type AccessKind = 'read' | 'write' | 'compare'

export interface Access {
  name: string // the list variable that was touched
  index: number // which cell
  kind: AccessKind
}

export interface TurtleLine {
  x1: number
  y1: number
  x2: number
  y2: number
  color: string
  width: number
}

export interface TurtleState {
  x: number
  y: number
  angle: number // degrees (0 = right, 90 = up, etc)
  penDown: boolean
  color: string
  lines: TurtleLine[]
  fills?: { points: [number, number][]; color: string }[]
  words?: { x: number; y: number; text: string; color: string; size: number; align: string }[]
  paper?: string // background color
  hidden?: boolean
}

// One "movie frame" of the running program. The player steps through these
// like frames of a video. Each frame is a snapshot of the whole program
// state plus a friendly note describing what just happened.
export interface Frame {
  line: number // 1-based source line to highlight (0 = none)
  vars: Record<string, Value> // every variable and its current value
  output: string[] // console output produced so far
  note: string // kid-friendly narration of this step
  accesses: Access[] // list cells touched in this step (for highlighting)
  kind: StepKind // used to pick an icon / colour for the step
  stack?: string[] // call stack of user function names (outermost → current)
  nodeId?: number // active recursion-tree node id for this step (-1 = none)
  turtle?: TurtleState // 2D turtle graphics state snapshot
  changed?: string[] // variables given a new value in this step
  check?: { text: string; ok: boolean } // a rule with its real values filled in, e.g. "8 > 1"
  decimals?: string[] // variables holding a decimal number, like 87.0
  loop?: { round: number; total: number; over?: string; item?: string } // which trip around a for-loop this is
  curve?: Curve // how the loss and the score changed while a program learns
  ui?: import('../python/ui').Look // the program's own window
  heap?: Heap // linked objects: lists, trees and maps made from the learner's own classes
  ask?: string // the program is waiting for an answer to this question
}

export interface Curve { points: ({ at: number } & Record<string, number>)[]; total: number }

// A single call in the recursion tree (built from call/return trace events).
export interface TreeNode {
  id: number
  parent: number // -1 for a root call
  label: string // e.g. "fib(6)"
  depth: number
  born: number // step index when the call started
  dead: number // step index when it returned (-1 = still on the stack)
  result?: string // what the call gave back
}

export type StepKind =
  | 'start'
  | 'assign'
  | 'print'
  | 'check'
  | 'loop'
  | 'update'
  | 'call'
  | 'return'
  | 'oops'
  | 'ask'
  | 'done'

export interface RunResult {
  frames: Frame[]
  tree: TreeNode[]
  output: string[]
  error: string | null
  errorLine: number | null
  unsupported: boolean // valid Python, but only the full Python engine can run it
  truncated: boolean // the run finished, but only the first part was recorded
  probes: Value[] // values of the extra expressions requested by the caller
}
