import { describe, it, expect } from 'vitest'
import { format, inspect } from 'node:util'
import { GitToken, REDACTED_TOKEN, scrubToken, type GitConfig } from './index'

const RAW = 'ghp_TESTONLY0123456789abcdefABCDEF'

const config = (): GitConfig => ({
  token: GitToken.from(RAW),
  repo: 'owner/repo',
  rootDir: '.specifica/',
})

describe('GitToken', () => {
  it('reveal() returns the raw value', () => {
    expect(GitToken.from(RAW).reveal()).toBe(RAW)
  })

  it('rejects an empty or non-string token', () => {
    expect(() => GitToken.from('')).toThrow(TypeError)
    expect(() => GitToken.from(undefined as unknown as string)).toThrow(TypeError)
  })

  it('redacts String(), template literals and concatenation', () => {
    const t = GitToken.from(RAW)
    expect(String(t)).toBe(REDACTED_TOKEN)
    expect(`${t}`).toBe(REDACTED_TOKEN)
    expect('token=' + t).toBe(`token=${REDACTED_TOKEN}`)
  })

  it('redacts JSON.stringify of the token and of a GitConfig', () => {
    expect(JSON.stringify(GitToken.from(RAW))).toBe(JSON.stringify(REDACTED_TOKEN))
    const json = JSON.stringify(config())
    expect(json).not.toContain(RAW)
    expect(JSON.parse(json).token).toBe(REDACTED_TOKEN)
  })

  it('redacts util.inspect and console-style formatting', () => {
    const t = GitToken.from(RAW)
    for (const out of [
      inspect(t),
      inspect(config()),
      inspect(config(), { showHidden: true, depth: Infinity }),
      format('%s', t),
      format('%o', config()),
      format('%O', config()),
      format('%j', config()),
      format(config()),
    ]) {
      expect(out).not.toContain(RAW)
      expect(out).toContain(REDACTED_TOKEN)
    }
  })

  it('exposes no enumerable keys, so spreading or Object.entries cannot leak it', () => {
    const t = GitToken.from(RAW)
    expect(Object.keys(t)).toEqual([])
    expect(JSON.stringify({ ...t })).not.toContain(RAW)
    expect(JSON.stringify(Object.entries(config()))).not.toContain(RAW)
  })
})

describe('scrubToken', () => {
  it('replaces every occurrence of the raw token', () => {
    const t = GitToken.from(RAW)
    const msg = `401 for https://x-access-token:${RAW}@github.com/o/r.git (token ${RAW})`
    const out = scrubToken(msg, t)
    expect(out).not.toContain(RAW)
    expect(out).toBe(
      `401 for https://x-access-token:${REDACTED_TOKEN}@github.com/o/r.git (token ${REDACTED_TOKEN})`,
    )
  })

  it('scrubs the URL-encoded form too', () => {
    const raw = 'abc/def+ghi='
    const t = GitToken.from(raw)
    const out = scrubToken(`url: https://h/?t=${encodeURIComponent(raw)} raw: ${raw}`, t)
    expect(out).not.toContain(raw)
    expect(out).not.toContain(encodeURIComponent(raw))
  })

  it('leaves text without the token, or with no token, unchanged', () => {
    expect(scrubToken('nothing here', GitToken.from(RAW))).toBe('nothing here')
    expect(scrubToken(`has ${RAW}`, undefined)).toBe(`has ${RAW}`)
  })
})
