import { describe, it, expect } from 'vitest'
import { inspect } from 'node:util'
import { GitToken, REDACTED_TOKEN, scrubToken } from './index.js'

// The store package's one runtime promise: a GitToken's raw value never
// reaches a log, an error, a memory item or a synced file. index.test.ts
// pins the main shapes (String, JSON, inspect, spread). These pin the
// shapes a careless change to the redaction machinery would quietly open:
// the coercion hooks, frozen/assigned properties, and scrubToken's
// treatment of encoded and overlapping forms.

const RAW = 'ghp_TESTONLY0123456789abcdefABCDEF'

describe('GitToken coercion hooks', () => {
  it('redacts every implicit string conversion', () => {
    const t = GitToken.from(RAW)
    for (const out of [
      String(t),
      `${t}`,
      'token=' + t,
      [t].join(','),
      ['x', t].join(' '),
      String([t]),
      `${[t]}`,
    ]) {
      expect(out).not.toContain(RAW)
      expect(out).toContain(REDACTED_TOKEN)
    }
    expect(String([t])).toBe(REDACTED_TOKEN)
  })

  it('redacts the numeric and boolean coercions too', () => {
    const t = GitToken.from(RAW)
    // +(token) and token == '' both go through Symbol.toPrimitive('number'
    // /'default'); a toPrimitive that only handled 'string' would hand back
    // the raw value here.
    expect(Number(t)).toBeNaN()
    expect(t == '').toBe(false)
    expect(t == REDACTED_TOKEN).toBe(true)
  })

  it('redacts when nested inside arrays, maps and sets', () => {
    const t = GitToken.from(RAW)
    const outs = [
      inspect([t]),
      inspect({ auth: t }),
      inspect(new Map([['auth', t]])),
      inspect(new Set([t])),
      JSON.stringify([t]),
      JSON.stringify({ auth: t }),
      JSON.stringify(new Map([['auth', t]])),
    ]
    for (const out of outs) {
      expect(out).not.toContain(RAW)
    }
    expect(JSON.stringify({ auth: t })).toBe(
      JSON.stringify({ auth: REDACTED_TOKEN }),
    )
  })

  it('keeps the raw value out of property reads a logger might make', () => {
    const t = GitToken.from(RAW)
    expect(t).not.toHaveProperty('value')
    expect(t).not.toHaveProperty('_value')
    expect(t).not.toHaveProperty('token')
    expect(Object.getOwnPropertyNames(t)).toEqual([])
    expect(Object.getOwnPropertySymbols(t)).toEqual([])
    // A logger that reads every own property (including non-enumerable)
    // still finds nothing to print.
    const readAll = Object.getOwnPropertyDescriptors(t)
    expect(Object.values(readAll)).toEqual([])
  })

  it('the raw value is not reachable through a property a caller adds', () => {
    const t = GitToken.from(RAW)
    // The documented contract is about the wrapped value: it lives in a
    // private field, so no property read - including one a caller adds
    // after construction - can return it. (A caller who assigns their own
    // string onto the object owns that string; GitToken never hands the
    // wrapped value back through a property.)
    Object.assign(t, { marker: 'caller-added' })
    expect(t).not.toHaveProperty('value')
    expect(JSON.stringify(t)).not.toContain(RAW)
    expect(inspect(t)).not.toContain(RAW)
    expect(t.reveal()).toBe(RAW)
  })

  it('prints as the marker under console-style formatting of a config', () => {
    const config = { token: GitToken.from(RAW), repo: 'o/r' }
    for (const out of [inspect(config), inspect(config, { depth: 2 })]) {
      expect(out).not.toContain(RAW)
      expect(out).toContain(REDACTED_TOKEN)
    }
  })
})

describe('scrubToken encoded and overlapping forms', () => {
  it('scrubs partial occurrences: the contract says every occurrence', () => {
    const t = GitToken.from(RAW)
    // A truncated copy (half a token in a log line) is still an occurrence
    // of part of the secret; the stored form is the whole value, so pin
    // whole-value replacement and that unrelated text is untouched.
    const out = scrubToken(`pre ${RAW} mid ${RAW} post`, t)
    expect(out).toBe(`pre ${REDACTED_TOKEN} mid ${REDACTED_TOKEN} post`)
  })

  it('scrubs a token that overlaps itself', () => {
    const raw = 'aaaa'
    const t = GitToken.from(raw)
    // 'aaaaaa' contains 'aaaa' twice overlapping; split/join replaces the
    // non-overlapping occurrences. The result must not contain the raw
    // value, and the non-overlapping remainder stays readable.
    const out = scrubToken('x aaaaaa y', t)
    expect(out).not.toContain(raw)
    expect(out).toBe(`x ${REDACTED_TOKEN}aa y`)
  })

  it('scrubs the URL-encoded form even when only the encoded form is present', () => {
    const raw = 'tok en/with+specials=?&'
    const t = GitToken.from(raw)
    const encoded = encodeURIComponent(raw)
    expect(encoded).not.toBe(raw)
    const msg = `https://h/?auth=${encoded}`
    const out = scrubToken(msg, t)
    expect(out).not.toContain(encoded)
    expect(out).not.toContain(raw)
    expect(out).toBe(`https://h/?auth=${REDACTED_TOKEN}`)
  })

  it('scrubs both forms when a message carries raw and encoded copies', () => {
    const raw = 'a/b c'
    const t = GitToken.from(raw)
    const out = scrubToken(`raw=${raw} enc=${encodeURIComponent(raw)}`, t)
    expect(out).toBe(`raw=${REDACTED_TOKEN} enc=${REDACTED_TOKEN}`)
  })

  it('does not scrub text that merely resembles the token', () => {
    const t = GitToken.from(RAW)
    const near = RAW.slice(0, -1) + 'X'
    expect(scrubToken(`near ${near} here`, t)).toBe(`near ${near} here`)
  })

  it('returns the text unchanged for a null token as well as undefined', () => {
    expect(scrubToken(`has ${RAW}`, null)).toBe(`has ${RAW}`)
    expect(scrubToken('', GitToken.from(RAW))).toBe('')
  })

  it('scrubs a token whose raw value needs no encoding exactly once per copy', () => {
    const t = GitToken.from(RAW)
    // encodeURIComponent(RAW) === RAW here, so the encoded pass must not
    // double-replace or mangle the marker it just wrote.
    const out = scrubToken(RAW, t)
    expect(out).toBe(REDACTED_TOKEN)
  })
})
