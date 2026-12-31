import { describe, it, expect } from 'vitest'
import { parse, serialize, validate } from './index.js'

// The frontmatter block parse() declines: a block that matches the
// `--- … ---` shape but yields no metadata (every line a comment or blank,
// or its only line has no key). extractFrontmatter then returns no metadata
// and the body after the closing rule — so the block itself is dropped from
// the parsed item, and a serialize() of that item has no frontmatter to
// write back. validate() must still tell the truth about such a block: a
// comment-only block is inside the subset (no error), while a line with no
// key before its colon is outside it and is named. These pin the one path
// the other suites reach only through a sibling case (a comment beside a
// real key here, a blank line beside a duplicate there).

describe('a frontmatter block with no key: value line', () => {
  it('parse drops a comment-only block and keeps the body after it', () => {
    const md = '---\n# just a comment\n---\nBody'
    const item = parse('plain', md)
    expect(item.metadata).toBeUndefined()
    expect(item.spec).toBe('Body')
    // Nothing to write back: the comment does not survive a roundtrip.
    expect(serialize(item).spec).toBe('Body')
  })

  it('parse drops a blank-only block the same way', () => {
    const md = '---\n\n---\nBody'
    const item = parse('plain', md)
    expect(item.metadata).toBeUndefined()
    expect(item.spec).toBe('Body')
  })

  it('a comment-only block is inside the subset: validate reports no error', () => {
    const md = '---\n# just a comment\n---\nBody'
    expect(validate({ 'spec.md': md }).errors).toEqual([])
  })

  it('a line whose colon has no key before it yields no metadata and is named', () => {
    const md = '---\n: noval\n---\nBody'
    const item = parse('plain', md)
    expect(item.metadata).toBeUndefined()
    expect(item.spec).toBe('Body')
    expect(validate({ 'spec.md': md }).errors).toEqual([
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
