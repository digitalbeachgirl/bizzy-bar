// The cache card's drawings. Pure: each function returns an SVG string the band
// hands to Svg. Nothing here touches the engine.
// Bizzy Bar: based on the RoboNuggets ribbon by Jay E (MIT). Changed for the
// Beehive: yellow where the original had orange, Bizzy in place of Robo, honeycomb
// dots, white chip words, a white Show / Hide pill.

import { BIZZY_EYES, BIZZY_LAYERS, BIZZY_LID } from './bizzy'
import { textShapes, textWidth } from './glyphs'

export type Mode = 'warm' | 'cold'
export type Kind = 'wide' | 'stacked' | 'tight'

// The band's own colours, measured from the app.
export const BG = '#24221c'
export const TEXT = '#e8e2d2'
export const MUTED = '#8d8775'
export const EMPTY = '#4a463b'
export const LINE = '#36332b'
export const YELLOW = '#f5a623'
/** The Show / Hide pill: white, so it stands out on the dark band. */
export const PILL = '#ffffff'
/** Words on the WARM, COLD and YOU chips: white (Sondra's pick). */
export const CHIP_TEXT = '#ffffff'
/** From this many tokens the band shows the /session-handoff note. */
export const HANDOFF_AT = 200_000

// The cache's two states in a muted shade: desaturated so they sit
// beside the band's own yellow.
export const HUE: Record<Mode, string> = { warm: '#cc6363', cold: '#6aaabd' }
/** Text on a filled chip. */
export const INK = '#1c1a16'
export const WORD: Record<Mode, string> = { warm: 'WARM', cold: 'COLD' }

/** The prompt cache lives an hour after the last request that read or wrote it. */
export const TTL_MIN = 60
export const TTL_MS = TTL_MIN * 60 * 1000

/** One row needs about 78 columns for two windows; under that, each window stacks. */
export const WIDE_AT = 78
/** Under this the dot bars shrink and the cache gets its own row. */
export const TIGHT_AT = 42

export const kindOf = (columns: number): Kind => (columns >= WIDE_AT ? 'wide' : columns >= TIGHT_AT ? 'stacked' : 'tight')

/**
 * The band's width in CSS pixels for a column count: the engine keeps 5 cells
 * for its [-], and a cell is 12 px (the app's code font advance). Rounds down,
 * so the card never runs past the slot; the few pixels left are band colour.
 */
export const bandPx = (columns: number): number => (columns + 5) * 12

// $ per million tokens: input, and the cache read. The 1-hour cache write is 2 times
// input. Haiku 5.5 is $0.10 up to 100K tokens and $0.50 above; long sessions use the
// higher rate.
export type Model = { id: string; NAME: string; input: number; read: number }
export const MODELS: Model[] = [
  { id: 'fable', NAME: 'FABLE', input: 10, read: 0.25 },
  { id: 'opus', NAME: 'OPUS', input: 4, read: 0.2 },
  { id: 'sonnet', NAME: 'SONNET', input: 2, read: 0.2 },
  { id: 'haiku', NAME: 'HAIKU', input: 0.5, read: 0.05 },
]

/** Which row of MODELS a model id belongs to, or null for one the card doesn't price. */
export const familyOf = (model: string | null | undefined): string | null => {
  const m = (model ?? '').toLowerCase()
  return MODELS.find(x => m.includes(x.id))?.id ?? null
}

export const coldCost = (m: Model, tokens: number): number => (tokens / 1e6) * m.input * 2
export const warmCost = (m: Model, tokens: number): number => (tokens / 1e6) * m.read
export const costOf = (m: Model, mode: Mode, tokens: number): number => (mode === 'cold' ? coldCost(m, tokens) : warmCost(m, tokens))
export const usd = (n: number): string => '$' + n.toFixed(2)
export const tok = (n: number): string => (n >= 1e6 ? `${Number((n / 1e6).toFixed(1))}M` : `${Math.round(n / 1000)}k`)

/** Idle time the way the card writes it: 18m, 2h 5m, 3d 9h. */
export const fmtIdle = (ms: number): string => {
  const mins = Math.max(0, Math.floor(ms / 60000))
  if (mins < 60) return `${mins}m`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours}h ${mins % 60}m`
  return `${Math.floor(hours / 24)}d ${hours % 24}h`
}

/** What every drawing of the cache reads. */
export type CacheView = {
  mode: Mode
  /** How long since the last request, written out: 3d 9h, 18m. */
  idle: string
  /** The same in whole minutes, for the warm countdown. */
  idleMin: number
  /** Context the next request re-sends. */
  tokens: number
  /** The model's context window. */
  window: number
  /** This session's MODELS id, or null when the model isn't priced. */
  mine: string | null
}

export const mineModel = (v: CacheView): Model | undefined => MODELS.find(m => m.id === v.mine)

// ---------- SVG helpers ----------
export const svgDoc = (w: number, h: number, body: string, _font?: boolean): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">` + body + '</svg>'

// ---------- Rounded chips (WARM, COLD, YOU) ----------
// A text background can't be rounded, so a chip is a small drawing. The mod can't
// measure text, so each chip's size was measured once, in the
// embedded font: width = the word plus 0.62 em of padding each side, height 1.65 em.
const CHIP: Record<string, { w: number; h: number }> = {
  'WARM@13': { w: 63, h: 21 },
  'COLD@13': { w: 58, h: 21 },
  'WARM@11': { w: 54, h: 18 },
  'COLD@11': { w: 50, h: 18 },
  'YOU@10': { w: 36, h: 17 },
}

export const chipShapes = (x: number, y: number, word: string, fill: string, size: number, ls: number): { w: number; h: number; svg: string } => {
  const { w, h } = CHIP[`${word}@${size}`] ?? { w: Math.round(word.length * size * 0.8 + size * 1.24), h: Math.round(size * 1.65) }
  return {
    w,
    h,
    svg:
      `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${Math.round(h * 0.32)}" fill="${fill}"/>` +
      textShapes(x + w / 2, y + h / 2 + size * 0.36, word, { size, bold: true, fill: CHIP_TEXT, ls, anchor: 'middle' }),
  }
}

/** The WARM or COLD chip beside Bizzy in the band's row. */
export const chipSvg = (mode: Mode): { source: string; w: number; h: number } => {
  const c = chipShapes(0, 0, WORD[mode], HUE[mode], 10, 0.8)
  return { source: svgDoc(c.w, c.h, c.svg, true), w: c.w, h: c.h }
}

// ---------- Bizzy: one bee for WARM and COLD (Sondra's pick), bobbing while warm ----------
/** Bizzy in a box `size` pixels square, top-left at x, y. SMIL only, so the Svg needs isInteractive. */
// Ice Bizzy (a MOCK-UP for Sondra, 2026-12-20, not in the band yet): every colour
// turned to a shade of the cold blue by how light it is, like the RoboNuggets cold robot.
const ICE = (fill: string): string => {
  const n = parseInt(fill.slice(1), 16)
  const l = 0.3 * (n >> 16) + 0.59 * ((n >> 8) & 255) + 0.11 * (n & 255)
  return l < 70 ? '#1d4a5e' : l < 150 ? '#4f93ab' : l < 215 ? '#9fd3e3' : '#e8f7fc'
}

// Her picture, cropped to his whole wingspan and down to his legs (her ask
// 2026-12-20: wings not cut at the sides, less of the bottom cut off).
const CROP = { x: 104, y: 36, w: 816, h: 770 }
/** How wide Bizzy is when drawn `h` pixels tall. */
export const bizzyWidth = (h: number): number => (h * CROP.w) / CROP.h

/** Bizzy drawn `h` pixels tall, top-left at x, y. WARM: yellow, bobs and blinks.
 *  COLD: ice blue with ice along the bottom (her pick 2026-12-20), blinks slowly.
 *  SMIL only, so the Svg needs isInteractive. */
export const bizzyShapes = (x: number, y: number, h: number, mode: Mode, ice = mode === 'cold'): string => {
  // Sondra's own Bizzy, traced into flat shapes from her picture (the app shows no
  // picture files inside a drawing).
  const k = h / CROP.h
  const w = bizzyWidth(h)
  const ease = 'calcMode="spline" keyTimes="0;0.5;1" keySplines=".45 0 .55 1;.45 0 .55 1"'
  const tint = ice ? ICE : (f: string) => f
  const art = BIZZY_LAYERS.map(l => `<path fill="${tint(l.fill)}" fill-rule="evenodd" d="${l.d}"/>`).join('')
  // The blink: a lid in his head colour with a dark rim closes over each eye for a moment.
  const blinkDur = mode === 'warm' ? '3.4s' : '6s'
  const lids = BIZZY_EYES.map(([ex, ey, ew, eh]) =>
    `<g transform="translate(${ex + ew / 2} ${ey + eh / 2})"><g transform="scale(1 0)">` +
    `<animateTransform attributeName="transform" type="scale" values="1 0;1 0;1 1;1 0" keyTimes="0;0.9;0.94;1" dur="${blinkDur}" repeatCount="indefinite"/>` +
    `<ellipse rx="${ew / 2 + 6}" ry="${eh / 2 + 6}" fill="${tint(BIZZY_LID)}" stroke="${tint(BIZZY_LAYERS[0].fill)}" stroke-width="14"/></g></g>`,
  ).join('')
  const bee = `<g transform="scale(${k}) translate(${-CROP.x} ${-CROP.y})">${art}${lids}</g>`
  // Ice along the bottom of his box: a frost band with icicles hanging from it.
  const frost = ice
    ? `<rect x="0" y="${h * 0.86}" width="${w}" height="${h * 0.08}" rx="${h * 0.04}" fill="#cfeaf3"/>` +
      [0.1, 0.28, 0.5, 0.72, 0.9].map((f, n) => {
        const iw = h * 0.08, len = h * (n % 2 ? 0.05 : 0.09), cx = w * f
        return `<path d="M${cx - iw / 2} ${h * 0.93} L${cx + iw / 2} ${h * 0.93} L${cx} ${h * 0.93 + len}Z" fill="#cfeaf3"/>`
      }).join('')
    : ''
  if (mode === 'cold') return `<g transform="translate(${x} ${y})">${bee}${frost}</g>`
  return (
    `<g transform="translate(${x} ${y})"><g>` +
    `<animateTransform attributeName="transform" type="translate" values="0 0;0 ${h * 0.07};0 0" dur="1.2s" repeatCount="indefinite" ${ease}/>` +
    bee +
    `</g></g>`
  )
}

/** Bizzy beside the chip in the band's row: 28 px tall. */
export const BIZZY_SIZE = 28
// He sits at the TOP of a taller box and bobs DOWN, so he rides higher than the row's middle
// (her ask 2026-12-20: move him up into the free space). The app rounds part-row offsets
// to whole rows, so the lift is drawn inside the picture: 12 px of empty space under him.
const BIZZY_LIFT = 12
export const BIZZY_BOX = { w: Math.ceil(bizzyWidth(BIZZY_SIZE)), h: BIZZY_SIZE + BIZZY_LIFT }
export const bizzySvg = (mode: Mode): string =>
  svgDoc(BIZZY_BOX.w, BIZZY_BOX.h, bizzyShapes(0, 0, BIZZY_SIZE, mode), false)

// ---------- Honeycomb dots for a usage window ----------
const HEX_W = 7
const HEX_H = 8
const HEX_GAP = 2
/** `on` lit cells of `cells`, as small hexagons: lit in `fill`, the rest in EMPTY. */
export const hexBarSvg = (on: number, cells: number, fill: string): { source: string; w: number; h: number } => {
  const w = cells * HEX_W + (cells - 1) * HEX_GAP
  const h = HEX_H
  let body = ''
  for (let i = 0; i < cells; i++) {
    const x = i * (HEX_W + HEX_GAP)
    const pts = [
      [x + HEX_W / 2, 0], [x + HEX_W, h * 0.25], [x + HEX_W, h * 0.75],
      [x + HEX_W / 2, h], [x, h * 0.75], [x, h * 0.25],
    ].map(p => p.join(',')).join(' ')
    body += `<polygon points="${pts}" fill="${i < on ? fill : EMPTY}"/>`
  }
  return { source: svgDoc(w, h, body, false), w, h }
}

// ---------- The SHOW / HIDE button, centered on the band's top line ----------
// Her asks 2026-12-20: capital letters, an arrow so members know to click (up on
// SHOW, down on HIDE), a rounded rectangle like RoboNuggets' button, and a softer white.
export const pillSvg = (word: 'Show' | 'Hide'): { source: string; w: number; h: number } => {
  const label = word.toUpperCase()
  const o = { size: 10.5, bold: true, fill: INK, ls: 1 } as const
  const tw = textWidth(label, o)
  const aw = 7, gap = 5, pad = 9
  const w = Math.ceil(pad + tw + gap + aw + pad)
  const h = 20
  const ax = pad + tw + gap, cy = h / 2
  const arrow = word === 'Show'
    ? `<path d="M${ax} ${cy + 2.5} L${ax + aw} ${cy + 2.5} L${ax + aw / 2} ${cy - 3}Z" fill="${INK}"/>`
    : `<path d="M${ax} ${cy - 2.5} L${ax + aw} ${cy - 2.5} L${ax + aw / 2} ${cy + 3}Z" fill="${INK}"/>`
  const body =
    `<rect x="0" y="0" width="${w}" height="${h}" rx="4" fill="${PILL}" fill-opacity="0.8"/>` +
    textShapes(pad, h / 2 + 3.8, label, o) + arrow
  return { source: svgDoc(w, h, body, true), w, h }
}

// ---------- The card, laid out for the band's width ----------
type TextOpts = { size?: number; w?: number; fill?: string; ls?: number; anchor?: string }

/** The gap between the row and the card, drawn inside the card. */
const CARD_TOP = 6

export const cardSvg = (v: CacheView, kind: Kind, W: number): { source: string; w: number; h: number; alt: string } => {
  const mode = v.mode
  const cold = mode === 'cold'
  const HUEM = HUE[mode]
  const FIRE = HUE.warm
  const ICE = HUE.cold
  const t = (x: number, y: number, str: string, o: TextOpts = {}) =>
    textShapes(x, y, str, { size: o.size || 11, bold: (o.w || 700) >= 700, fill: o.fill || MUTED, ls: o.ls ?? 0, anchor: (o.anchor || 'start') as 'start' | 'middle' | 'end' })
  const vline = (x: number, y: number, h: number) => `<rect x="${x}" y="${y}" width="1" height="${h}" fill="${LINE}"/>`
  const hline = (y: number) => `<rect x="13" y="${y}" width="${W - 26}" height="1" fill="${LINE}"/>`

  // How long since the last reply, with Bizzy and the chip in the header.
  const zoneIdle = (x: number, y: number, w: number, o: { compact?: boolean; header?: boolean } = {}) => {
    const k = o.compact ? { lab: 24, big: 60, bs: 30, line: 80, cap: 100 } : { lab: 30, big: 72, bs: 38, line: 96, cap: 120 }
    let g = ''
    if (o.header) {
      g += bizzyShapes(x - 2, y + k.lab - 19, 22, mode)
      const c = chipShapes(x + 26, y + k.lab - 13, WORD[mode], HUEM, 11, 1)
      g += c.svg + t(x + 26 + c.w + 8, y + k.lab, 'IDLE', { ls: 1.4 })
    } else {
      g += t(x, y + k.lab, 'IDLE', { ls: 1.4 })
    }
    g += t(x, y + k.big, v.idle, { size: k.bs, w: 600, fill: TEXT })
    const ly = y + k.line
    const x0 = x + 3
    const x1 = x + w - 14
    if (cold) {
      g += `<line x1="${x0}" y1="${ly}" x2="${x0 + 18}" y2="${ly}" stroke="${FIRE}" stroke-width="5" stroke-linecap="round"/>`
      for (let cx = x0 + 30; cx <= x1 - 14; cx += 9) g += `<circle cx="${cx}" cy="${ly}" r="2.2" fill="${ICE}"/>`
      g += `<circle cx="${x1}" cy="${ly}" r="5.5" fill="${ICE}"/>`
      g += t(x, y + k.cap, 'warm 1h', { size: 12, w: 600, fill: FIRE })
      g += t(x1 + 5, y + k.cap, 'cold now', { size: 12, w: 600, fill: ICE, anchor: 'end' })
    } else {
      const now = x0 + (x1 - x0) * Math.min(1, v.idleMin / TTL_MIN)
      g += `<line x1="${x0}" y1="${ly}" x2="${now}" y2="${ly}" stroke="${FIRE}" stroke-width="5" stroke-linecap="round"/>`
      for (let cx = now + 12; cx <= x1 - 12; cx += 9) g += `<circle cx="${cx}" cy="${ly}" r="2.2" fill="${EMPTY}"/>`
      g += `<circle cx="${x1}" cy="${ly}" r="4.5" fill="none" stroke="${ICE}" stroke-width="2"/>`
      g += t(x, y + k.cap, 'last reply', { size: 12, w: 500 })
      g += t(x1 + 5, y + k.cap, `cold in ${Math.max(0, TTL_MIN - v.idleMin)}m`, { size: 12, w: 600, fill: ICE, anchor: 'end' })
    }
    return g
  }

  // The conversation's size, as a dot grid of the context window.
  const zoneSize = (x: number, y: number, w: number, o: { compact?: boolean } = {}) => {
    const share = v.window > 0 ? Math.min(1, v.tokens / v.window) : 0
    let g = t(x, y + (o.compact ? 24 : 30), cold ? 'RE-CACHE' : 'IN CACHE', { ls: 1.4 })
    const big = (yy: number, bs: number, ts: number) =>
      textShapes(x, yy, tok(v.tokens), { size: bs, fill: TEXT }) +
      textShapes(x + textWidth(tok(v.tokens), { size: bs, fill: TEXT }) + 7, yy, 'tokens', { size: ts, fill: MUTED })
    const grid = (gx: number, gy: number, cols: number, step: number) => {
      let d = ''
      const lit = Math.round(share * cols * 2)
      for (let r = 0; r < 2; r++)
        for (let c = 0; c < cols; c++) d += `<circle cx="${gx + 3 + c * step}" cy="${gy + r * 9}" r="3" fill="${r * cols + c < lit ? HUEM : EMPTY}"/>`
      return d
    }
    if (o.compact) {
      const cols = 20
      const gx = x + w - (cols - 1) * 9.6 - 6
      return g + big(y + 56, 26, 14) + grid(gx, y + 42, cols, 9.6)
    }
    // 25 dots a row on the page; fewer only where the band is too narrow for them.
    const cols = Math.max(10, Math.min(25, Math.floor(w / 9.6)))
    return g + big(y + 72, 38, 15) + grid(x, y + 90, cols, 9.6) + t(x, y + 120, `${Math.round(share * 100)}% of the ${tok(v.window)} context`, { size: 12, w: 500 })
  }

  // What the next message costs, by model. One scale for both states (the cold
  // write's top price), so a warm read shows as the tiny bar it is.
  const zoneCost = (x: number, y: number, colW: number, o: { compact?: boolean } = {}) => {
    const k = o.compact
      ? { lab: 24, base: 100, rows: 6, step: 7, chip: 58, price: 88, name: 102 }
      : { lab: 30, base: 116, rows: 8, step: 8, chip: 70, price: 104, name: 120 }
    let g = t(x, y + k.lab, cold ? 'NEXT MESSAGE COSTS' : 'NEXT MESSAGE COSTS, CACHED', { ls: 1.4 })
    const top = Math.max(...MODELS.map(m => coldCost(m, v.tokens)))
    MODELS.forEach((m, i) => {
      const mine = m.id === v.mine
      const n = top > 0 ? Math.max(1, Math.round((costOf(m, mode, v.tokens) / top) * k.rows)) : 1
      const bx = x + i * colW
      for (let r = 0; r < k.rows; r++)
        for (let c = 0; c < 3; c++)
          g += `<circle cx="${bx + 3 + c * 8}" cy="${y + k.base - r * k.step}" r="2.8" fill="${r < n ? (mine ? HUEM : MUTED) : EMPTY}"/>`
      if (mine) g += chipShapes(bx + 30, y + k.chip, 'YOU', HUEM, 10, 0.8).svg
      g += t(bx + 30, y + k.price, usd(costOf(m, mode, v.tokens)), { size: 17, w: mine ? 700 : 500, fill: mine ? TEXT : MUTED })
      g += t(bx + 30, y + k.name, m.NAME, { size: 11, w: 700, fill: mine ? HUEM : MUTED, ls: 0.8 })
    })
    return g
  }

  let H: number
  let g: string
  if (kind === 'wide') {
    H = 132
    // 92 px a model column on the page's full width; tighter near the switch point,
    // where the last column still needs about 90 px for its price.
    const colW = Math.min(92, Math.floor((W - 640 - 103) / 3))
    g = zoneIdle(13, 0, 290, { header: true }) + vline(314, 18, H - 36) + zoneSize(340, 0, 260) + vline(614, 18, H - 36) + zoneCost(640, 0, colW)
  } else if (kind === 'stacked') {
    H = 266
    g =
      zoneIdle(13, 0, 290, { header: true }) +
      vline(314, 18, 96) +
      zoneSize(340, 0, W - 340 - 13) +
      hline(134) +
      zoneCost(13, 134, Math.min(160, (W - 26) / 4))
  } else {
    // Narrow: the cache row above already shows Bizzy and the chip.
    H = 296
    g =
      zoneIdle(13, 0, W - 26, { compact: true }) +
      hline(110) +
      zoneSize(13, 110, W - 26, { compact: true }) +
      hline(180) +
      zoneCost(13, 182, (W - 26) / 4, { compact: true })
  }
  const h = H + CARD_TOP
  const body = `<rect width="${W}" height="${h}" fill="${BG}"/><g transform="translate(0 ${CARD_TOP})">` + hline(0) + g + '</g>'
  const alt = cold
    ? `Cache cold. Idle ${v.idle}. Next message re-caches ${tok(v.tokens)} tokens.`
    : `Cache warm. Goes cold in ${Math.max(0, TTL_MIN - v.idleMin)} minutes. ${tok(v.tokens)} tokens cached.`
  return { source: svgDoc(W, h, body, true), w: W, h, alt }
}
