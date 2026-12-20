import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { CacheFacts, Fold, Window } from '../types'
import {
  BG, BIZZY_BOX, EMPTY, HANDOFF_AT, HUE, INK, LINE, MUTED, TEXT, TTL_MIN, TTL_MS, WORD, YELLOW,
  bandPx, bizzySvg, cardSvg, chipSvg, costOf, familyOf, fmtIdle, hexBarSvg, kindOf, mineModel, pillSvg, usd,
} from './cache-art'
import type { CacheView } from './cache-art'

// The Bizzy Bar, for AI Builders Beehive members. Based on the RoboNuggets
// ribbon by Jay E (MIT); the original's layout and colours are kept, with orange
// swapped for yellow.
//
// A band above the prompt in a warm dark look: card surface, cream text,
// honeycomb bars. Shows how much of each usage window is LEFT, 7-day first, then
// 5-hour, both yellow; a window under 15% adds a bold LOW.
//
// After the first reply it also shows the prompt cache: WARM (red chip, Bizzy
// bobbing) for an hour after the last request, then COLD (blue chip, Bizzy still)
// with what the next message costs to re-cache. Minutes left and idle time are
// yellow. A small white Show / Hide pill, centered on the band's top line, folds
// the card; warm starts folded, cold starts open, and a choice holds until the
// cache flips. From 200K tokens a note shows the real count and /session-handoff.
// Zero token cost: it reads the engine's own figures and draws.

const CELLS = 10
const LOW_AT = 15
const TIGHT_CELLS = 6
/** How often the band redraws, so the countdown and the warm-to-cold flip stay current. */
const TICK_MS = 30_000

const windows = atom({ plugin: 'bizzy-bar', key: 'windows' } as const, [] as Window[])
const cache = atom({ plugin: 'bizzy-bar', key: 'cache' } as const, null as CacheFacts | null)
const fold = atom({ plugin: 'bizzy-bar', key: 'fold' } as const, null as Fold | null)

const NAMES: Record<string, string> = { seven_day: '7D', five_hour: '5H', spend_limit: 'SPEND' }
const ORDER: Record<string, number> = { seven_day: 0, five_hour: 1 }
const COLORS: Record<string, string> = { seven_day: YELLOW, five_hour: YELLOW }

/** Tokens as the handoff note writes them: 203K, 1.2M. */
const tokK = (n: number): string => (n >= 1e6 ? `${Number((n / 1e6).toFixed(1))}M` : `${Math.round(n / 1000)}K`)

const clean = (list: readonly Window[]): Window[] =>
  list
    .map(w => ({ kind: w.kind, percentUsed: w.percentUsed, resetsAt: w.resetsAt }))
    .sort((a, b) => (ORDER[a.kind] ?? 9) - (ORDER[b.kind] ?? 9))

const dots = (left: number, cells: number): { on: string; off: string } => {
  const n = Math.max(0, Math.min(cells, Math.round((left / 100) * cells)))
  return { on: '●'.repeat(n), off: '·'.repeat(cells - n) }
}

const fmtReset = (iso: string | undefined, now: number): string => {
  if (!iso) return ''
  const ms = Date.parse(iso) - now
  if (Number.isNaN(ms)) return ''
  if (ms <= 0) return 'resetting'
  const mins = Math.round(ms / 60000)
  if (mins < 60) return `${mins}m`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours}h ${mins % 60}m`
  return `${Math.floor(hours / 24)}d ${hours % 24}h`
}

/** What the cache drawings read, or null until a request and its context size are known. */
export const viewOf = (c: CacheFacts | null, now: number): CacheView | null => {
  if (!c || c.lastAt <= 0 || c.tokens <= 0) return null
  const idleMs = Math.max(0, now - c.lastAt)
  return {
    mode: idleMs >= TTL_MS ? 'cold' : 'warm',
    idle: fmtIdle(idleMs),
    idleMin: Math.floor(idleMs / 60000),
    tokens: c.tokens,
    window: c.window,
    mine: familyOf(c.model),
  }
}

const pull = async ($: EngineInterface): Promise<void> => {
  const u = await $.session.usage()
  await update($, windows, () => clean(u.rateLimits))
}

/** Fresh context figures from the engine onto the cache facts, when it has them. */
const measure = async ($: EngineInterface, lastAt: number | null, model: string | null): Promise<void> => {
  const u = await $.session.usage()
  const m = model ?? (await $.session.model())
  await update($, cache, c => ({
    lastAt: lastAt ?? c?.lastAt ?? 0,
    tokens: u.context.tokens && u.context.tokens > 0 ? u.context.tokens : (c?.tokens ?? 0),
    window: u.context.window || c?.window || 0,
    model: m || c?.model || null,
  }))
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await pull($)
    $.clock.every(TICK_MS, () => $.ui.invalidate('ui.render'))
    return next(e)
  })

  on('session.measure', async ($, e, next) => {
    if (e.changed.includes('rateLimits')) {
      await update($, windows, () => clean(e.rateLimits))
    }
    if (e.changed.includes('context') && e.context.tokens && e.context.tokens > 0) {
      const tokens = e.context.tokens
      await update($, cache, c => (c ? { ...c, tokens, window: e.context.window || c.window } : c))
    }
    return next(e)
  })

  // A resumed or forked session knows how long it was away and how big it is.
  on('classic.SessionStart', async ($, e, next) => {
    const r = await next(e)
    if (e.source === 'clear' || e.source === 'compact') {
      await update($, cache, () => null)
      await update($, fold, () => null)
    } else if ((e.source === 'resume' || e.source === 'fork') && typeof e.seconds_since_last_response === 'number') {
      const now = await $.clock.now()
      const lastAt = now - e.seconds_since_last_response * 1000
      const window = (await $.session.usage()).context.window
      const model = typeof e.model === 'string' ? e.model : await $.session.model()
      const tokens = typeof e.context_tokens === 'number' ? e.context_tokens : 0
      await update($, cache, () => ({ lastAt, tokens, window, model }))
    }
    return r
  }).catch(($, e, next) => next(e)) // a band that fails to seed never holds up the session

  // Each main-thread request reads or writes the cache, so its start resets the hour.
  on('turn.step', async function* ($, e, next) {
    if (!e.agentId) {
      const now = await $.clock.now()
      await update($, cache, c => ({ lastAt: now, tokens: c?.tokens ?? 0, window: c?.window ?? 0, model: c?.model ?? null }))
    }
    yield* next(e)
  })

  on('turn.complete', async ($, e, next) => {
    const r = await next(e)
    if (e.agentId) return r
    const now = await $.clock.now()
    const c = await read($, cache)
    // turn.step stamps the exact request time; when no step of this turn did, the turn's end is the floor.
    const lastAt = !c || now - c.lastAt > e.durationMs ? now : c.lastAt
    await measure($, lastAt, e.usage?.model ?? null)
    return r
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) return next(e)

    const ui = $.ui.resolve(e)
    const { Box, Button, Text } = ui
    // Svg draws on desktop, mobile and VS Code; the terminal gets the text form.
    // Ask the surface, not the table: the terminal's table still lists Svg.
    const Svg = e.surface !== 'terminal' && 'Svg' in ui ? ui.Svg : null
    const list = await read($, windows)
    const now = await $.clock.now()
    const view = viewOf(await read($, cache), now)

    if (list.length === 0 && !view) {
      return (
        <Box backgroundColor={BG} paddingX={1}>
          <Text color={MUTED}>USAGE · waiting for the first reply</Text>
        </Box>
      )
    }

    const columns = e.props.bodyColumns ?? e.viewport?.columns ?? 100
    const kind = kindOf(columns)
    const isWide = kind === 'wide'
    const cells = kind === 'tight' ? TIGHT_CELLS : CELLS

    const parts = (w: Window) => {
      const left = Math.max(0, Math.round((100 - w.percentUsed) * 10) / 10)
      return {
        left,
        col: COLORS[w.kind] ?? TEXT,
        name: NAMES[w.kind] ?? w.kind.toUpperCase(),
        d: dots(left, cells),
        reset: fmtReset(w.resetsAt, now),
      }
    }

    // Honeycomb cells where the surface draws Svg; the terminal keeps its text dots.
    const bar = (p: ReturnType<typeof parts>) => {
      if (!Svg) {
        return [<Text key="on" color={p.col}>{p.d.on}</Text>, <Text key="off" color={EMPTY}>{p.d.off}</Text>]
      }
      const hb = hexBarSvg(p.d.on.length, cells, p.col)
      return [<Svg key="hex" source={hb.source} alt={`${p.left}% left`} width={hb.w} height={hb.h} />]
    }

    // Wide: every window on one row. Narrow: each window is a block of three
    // lines (name and dots, percent left, reset time) so nothing wraps or clips.
    const wide = (w: Window, i: number) => {
      const p = parts(w)
      return (
        <Box key={`w-${i}`} flexDirection="row" flexShrink={0} marginRight={3} alignItems="center">
          <Text color={MUTED} bold>{p.name} </Text>
          {bar(p)}
          <Text color={p.col} bold> {p.left}% left</Text>
          {p.left < LOW_AT ? <Text color={TEXT} bold> LOW</Text> : null}
          {p.reset ? <Text color={MUTED}> · {p.reset}</Text> : null}
        </Box>
      )
    }

    const stacked = (w: Window, i: number) => {
      const p = parts(w)
      return (
        <Box key={`w-${i}`} flexDirection="column" flexShrink={0} marginRight={3}>
          <Box flexDirection="row" alignItems="center">
            <Text color={MUTED} bold>{p.name} </Text>
            {bar(p)}
          </Box>
          <Box flexDirection="row">
            <Text color={p.col} bold>{p.left}% left</Text>
            {p.left < LOW_AT ? <Text color={TEXT} bold> LOW</Text> : null}
          </Box>
          {p.reset ? <Text color={MUTED}>resets {p.reset}</Text> : null}
        </Box>
      )
    }

    const label = (
      <Box key="label" flexShrink={0} marginRight={isWide ? 2 : 3}>
        <Text color={TEXT} bold>USAGE</Text>
      </Box>
    )
    const usage = list.length > 0
      ? list.map(isWide ? wide : stacked)
      : [<Box key="wait" flexShrink={0} marginRight={3}><Text color={MUTED}>waiting for the first reply</Text></Box>]

    // Before the first reply there is no cache to show: today's band, as it was.
    if (!view) {
      return (
        <Box flexDirection="row" backgroundColor={BG} paddingX={1} alignItems="center">
          {label}
          {usage}
        </Box>
      )
    }

    const mode = view.mode
    const cold = mode === 'cold'
    const hue = HUE[mode]
    const mine = mineModel(view)
    const stored = await read($, fold)
    // Folding needs the card, and the card is a drawing: the terminal stays folded.
    const open = Svg !== null && (stored && stored.mode === mode ? stored.open : cold)
    const toggle = () =>
      update($, fold, f => ({ mode, open: !(f && f.mode === mode ? f.open : mode === 'cold') }))

    const badge = Svg
      ? [
          <Svg key="bizzy" source={bizzySvg(mode)} alt={cold ? 'Bizzy, resting' : 'Bizzy, bobbing'} width={BIZZY_BOX.w} height={BIZZY_BOX.h} isInteractive />,
          <Text key="gap"> </Text>,
          (() => {
            const c = chipSvg(mode)
            return <Svg key="chip" source={c.source} alt={WORD[mode]} width={c.w} height={c.h} />
          })(),
        ]
      : [<Text key="chip" backgroundColor={hue} color={INK} bold>{` ${WORD[mode]} `}</Text>]

    // Minutes left and idle time are yellow (Sondra's pick); the price stays cream.
    const summary = cold
      ? [
          <Text key="idle" color={YELLOW} bold>{` ${view.idle} idle`}</Text>,
          mine ? <Text key="dot" color={MUTED}> · </Text> : null,
          mine ? <Text key="cost" color={TEXT} bold>{usd(costOf(mine, mode, view.tokens))}</Text> : null,
        ]
      : [<Text key="left" color={YELLOW} bold>{` ${Math.max(0, TTL_MIN - view.idleMin)}m left`}</Text>]

    // The white pill, centered on a thin line at the top of the band. It stays in
    // the middle however many tabs are open, so it never gets pushed off the edge.
    const word = open ? 'Hide' : 'Show'
    const pill = Svg ? (() => {
      const p = pillSvg(word)
      return (
        <Box key="pill-row" flexDirection="row" alignItems="center" paddingX={1}>
          <Box key="line-l" flexGrow={1} height={0.1} backgroundColor={LINE} />
          <Button key="cache-fold" plain label={word} onPress={toggle}>
            <Svg source={p.source} alt={word} width={p.w} height={p.h} />
          </Button>
          <Box key="line-r" flexGrow={1} height={0.1} backgroundColor={LINE} />
        </Box>
      )
    })() : null

    // From 200K tokens: the real count, which grows with the chat, and the command.
    const handoffOn = view.tokens >= HANDOFF_AT
    const handoffParts = [
      <Text key="h-k" color={YELLOW} bold>{tokK(view.tokens)}</Text>,
      <Text key="h-u" color={MUTED}> used  </Text>,
      <Text key="h-c" color={TEXT} bold>/session-handoff</Text>,
    ]
    // Sondra's pick: the note sits right of WARM when the row has room (her 7D only),
    // and drops to its own line when it does not (7D and 5H, or a narrow window).
    // ponytail: width counted in characters, a rough fit; measured layout if it ever clips.
    // The desktop font is proportional: a letter is about 0.65 of a column, a honeycomb
    // cell about 0.7 (9 px in a 12.75 px column). The terminal is one column a letter.
    const ch = Svg ? 0.65 : 1
    const winCols = (w: Window) => {
      const p = parts(w)
      const words = p.name.length + 1 + ` ${p.left}% left`.length + (p.reset ? ` · ${p.reset}`.length : 0)
      return words * ch + cells * (Svg ? 0.7 : 1) + 3
    }
    const cacheCols = Svg ? 6 + 4 + 10 * ch + 2 : 16
    const rowCols = 2 + 7 * ch + 2 + list.reduce((n, w) => n + winCols(w), 0) + cacheCols
    const handoffInline = handoffOn && kind === 'wide' && rowCols + 1 + 27 * ch <= columns

    let rows
    if (kind === 'wide') {
      rows = (
        <Box key="row" flexDirection="row" paddingX={1} alignItems="center">
          {label}
          {usage}
          {open ? null : (
            <Box key="inline" flexDirection="row" flexShrink={0} marginRight={2} alignItems="center">
              {badge}
              {summary}
            </Box>
          )}
          {handoffInline ? (
            <Box key="handoff" flexDirection="row" flexShrink={0} marginLeft={1}>{handoffParts}</Box>
          ) : null}
        </Box>
      )
    } else if (kind === 'stacked') {
      // The cache becomes a third stacked block, the same shape as 7D and 5H.
      rows = (
        <Box key="row" flexDirection="row" paddingX={1}>
          {label}
          {usage}
          {open ? null : (
            <Box key="block" flexDirection="column" flexShrink={0} marginRight={2}>
              <Box flexDirection="row" alignItems="center">{badge}</Box>
              <Text color={YELLOW} bold>{cold ? `${view.idle} idle` : `${Math.max(0, TTL_MIN - view.idleMin)}m left`}</Text>
              {mine ? (
                <Box flexDirection="row">
                  <Text color={TEXT} bold>{usd(costOf(mine, mode, view.tokens))}</Text>
                  <Text color={MUTED}> next</Text>
                </Box>
              ) : null}
            </Box>
          )}
        </Box>
      )
    } else {
      // Narrow: the cache gets its own row under the usage blocks.
      rows = [
        <Box key="row" flexDirection="row" paddingX={1}>
          {label}
          {usage}
        </Box>,
        <Box key="cache" flexDirection="row" paddingX={1} alignItems="center">
          {badge}
          {summary}
        </Box>,
      ]
    }

    const handoff = handoffOn && !handoffInline ? (
      <Box key="handoff" flexDirection="row" paddingX={1}>{handoffParts}</Box>
    ) : null

    let card = null
    if (open && Svg) {
      const c = cardSvg(view, kind, bandPx(columns))
      card = (
        <Box key="card" flexDirection="row">
          <Svg source={c.source} alt={c.alt} width={c.w} height={c.h} isInteractive={kind !== 'tight'} />
        </Box>
      )
    }

    return (
      <Box flexDirection="column" backgroundColor={BG}>
        {pill}
        {rows}
        {handoff}
        {card}
      </Box>
    )
  })
}
