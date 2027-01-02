import { describe, it, expect } from 'vitest'
import { parse, serialize, validate } from './index.js'

// A `--- … ---` block at the top with no `key: value` line. It may be the
// author's own text (a heading between two rules), so parse() keeps it in the
// spec and serialize() writes it back. Only a blank block is dropped.
// validate() still names a line that is not a key: value pair.

describe('a frontmatter block with no key: value line', () => {
  it.each([
    ['a heading between two rules', '---\n# My spec\n---\nBody'],
    ['a heading between two rules (CRLF)', '---\r\n# My spec\r\n---\r\nBody'],
    ['a line of text between two rules', '---\nMy spec\n---\nBody'],
    ['a line with no key before its colon', '---\n: noval\n---\nBody'],
  ])('keeps %s through parse() and serialize()', (_name, md) => {
    const item = parse('plain', md)
    expect(item.metadata).toBeUndefined()
    expect(item.spec).toBe(md)
    expect(serialize(item).spec).toBe(md)
  })

  it('drops a comment beside a real key, as before', () => {
    const item = parse('plain', '---\n# note\ntitle: a\n---\nBody')
    expect(item.metadata).toEqual({ title: 'a' })
    expect(item.spec).toBe('Body')
  })

  it('drops a blank-only block', () => {
    const item = parse('plain', '---\n\n---\nBody')
    expect(item.metadata).toBeUndefined()
    expect(item.spec).toBe('Body')
  })

  it('validate reports no error for a heading, and names a line with no key', () => {
    expect(validate({ 'spec.md': '---\n# My spec\n---\nBody' }).errors).toEqual([])
    expect(validate({ 'spec.md': '---\n: noval\n---\nBody' }).errors).toEqual([
      'spec.md frontmatter line 2: expected "key: value": : noval',
    ])
  })

  it('a spaced key is trimmed to the key and is inside the subset', () => {
    const md = '---\nkey : spaced\n---\nBody'
    const item = parse('plain', md)
    expect(item.metadata).toEqual({ key: 'spaced' })
    expect(validate({ 'spec.md': md }).errors).toEqual([])
  })
})
