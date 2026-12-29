import { describe, it, expect } from 'vitest'
import {
  parse,
  parseTasks,
  serialize,
  serializeTasks,
  validate,
  type Item,
  type Task,
} from './index.js'

// The package promises "Roundtrip safe - Parse and serialize without data
// loss" (README). These tests pin the edges that promise has to survive:
// values that merely look like structure, and files that are oddball but
// legal markdown.

describe('frontmatter roundtrip', () => {
  it('keeps a value containing a colon intact through parse and serialize', () => {
    const specMd = '---\nsee-also: docs: auth guide\nversion: 1.0\n---\n# Content\n'
    const item = parse('feature', specMd)

    expect(item.metadata).toEqual({ 'see-also': 'docs: auth guide', version: '1.0' })
    const out = serialize(item)
    expect(out.spec).toContain('see-also: docs: auth guide')
    // And the serialized form parses back to the same metadata.
    expect(parse('feature', out.spec).metadata).toEqual(item.metadata)
  })

  it('roundtrips an empty frontmatter value', () => {
    const item = parse('feature', '---\nowner:\nstatus: draft\n---\n# Body\n')

    expect(item.metadata).toEqual({ owner: '', status: 'draft' })
    expect(parse('feature', serialize(item).spec).metadata).toEqual(item.metadata)
  })

  it('does not read a horizontal rule as frontmatter when nothing closes it', () => {
    const specMd = '# Title\n\nSome text.\n\n---\n\nMore text that is not metadata.\n'
    const item = parse('feature', specMd)

    expect(item.metadata).toBeUndefined()
    expect(item.spec).toBe(specMd)
    expect(serialize(item).spec).toBe(specMd)
  })

  it('keeps an empty spec body with frontmatter instead of dropping the metadata', () => {
    const item = parse('feature', '---\nversion: 1.0\n---\n')

    expect(item.spec).toBe('')
    expect(item.metadata).toEqual({ version: '1.0' })
    const out = serialize(item)
    expect(out.spec).toContain('version: 1.0')
    expect(parse('feature', out.spec).metadata).toEqual({ version: '1.0' })
  })

  it('preserves the body byte-for-byte, including a leading blank line and a trailing newline', () => {
    const specMd = '---\nversion: 1.0\n---\n\n# Heading\n\nBody with a trailing blank line.\n\n'
    const item = parse('feature', specMd)

    expect(item.spec).toBe('\n# Heading\n\nBody with a trailing blank line.\n\n')
    expect(serialize(item).spec).toBe(specMd)
  })

  it('does not attach metadata parsed from another file', () => {
    const item = parse(
      'feature',
      '# No frontmatter here',
      '---\nlooks: like frontmatter\n---\nDesign body',
      '- [ ] Task',
    )

    expect(item.metadata).toBeUndefined()
    expect(item.design).toBe('---\nlooks: like frontmatter\n---\nDesign body')
  })
})

describe('serialize omits what is absent', () => {
  it('returns an empty object for an item with no files', () => {
    expect(serialize({ slug: 'bare' })).toEqual({})
  })

  it('keeps an empty-string spec the caller set, so parse and serialize agree', () => {
    // parse('slug', '') yields spec: '' — serialize must not then drop a file
    // the caller explicitly holds. (An intentionally empty spec.md is a real,
    // if odd, state; `validate` is the place that warns about it.)
    const item: Item = { slug: 'feature', spec: '' }
    expect(serialize(item).spec).toBe('')
    expect(serialize(parse('feature', '')).spec).toBe('')
  })
})

describe('tasks roundtrip', () => {
  it('keeps a title containing brackets readable', () => {
    const tasks = [{ title: 'Fix [router] and (legacy) path', done: false, order: 0 }]
    expect(parseTasks(serializeTasks(tasks))).toEqual(tasks)
  })

  it('roundtrips tasks through serialize and parse unchanged', () => {
    const tasks: Task[] = [
      { title: 'First', done: true, order: 0 },
      { title: 'Second, with a comma', done: false, order: 1 },
    ]
    expect(parseTasks(serializeTasks(tasks))).toEqual(tasks)
  })

  it('reads CRLF task files', () => {
    expect(parseTasks('- [ ] One\r\n- [x] Two\r\n')).toEqual([
      { title: 'One', done: false, order: 0 },
      { title: 'Two', done: true, order: 1 },
    ])
  })
})

describe('validate', () => {
  it('does not warn about a tasks.md that holds only whitespace and newlines', () => {
    const result = validate({ __slug: 'feature', 'tasks.md': '\n\n  \n' })
    expect(result.warnings).not.toContain('tasks.md has content but no valid checkboxes')
  })

  it('does not double-warn about an empty spec.md', () => {
    const result = validate({ __slug: 'feature', 'spec.md': '' })
    expect(result.warnings).toEqual(['spec.md is empty'])
  })

  it('warns about each empty file once, in file order', () => {
    const result = validate({
      __slug: 'feature',
      'design.md': '  ',
      'tasks.md': '',
    })
    expect(result.warnings).toEqual(['design.md is empty', 'tasks.md is empty'])
  })
})
