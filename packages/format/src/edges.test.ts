import { describe, it, expect } from 'vitest'
import {
  parse,
  parseTasks,
  serialize,
  serializeTasks,
  validate,
  slugify,
  isKebabCase,
  type Item,
  type Task,
} from './index.js'

// Edges the existing suites (index.test.ts, roundtrip.test.ts,
// slug-validation.test.ts) do not pin. Each asserts behaviour the format
// spec promises: a file that parses must serialize back to a file that
// parses to the same thing, and validate() must name what is wrong rather
// than silently passing it.

describe('frontmatter value shapes', () => {
  it('roundtrips an empty value', () => {
    const item = parse('plain', '---\nstatus: \n---\nBody')
    expect(item.metadata).toEqual({ status: '' })
    expect(serialize(item).spec).toBe('---\nstatus: \n---\nBody')
  })

  it('keeps a value that starts with a dash but is not a list item', () => {
    // '- token' would be a list item; '-token' is a plain value.
    const item = parse('plain', '---\nbranch: -feature\n---\nBody')
    expect(item.metadata).toEqual({ branch: '-feature' })
    const result = validate({ 'spec.md': '---\nbranch: -feature\n---\nBody' })
    expect(result.errors).toEqual([])
  })

  it('keeps a value containing # when it is not a comment', () => {
    const item = parse('plain', '---\ntitle: Issue #42 follow-up\n---\nBody')
    expect(item.metadata).toEqual({ title: 'Issue #42 follow-up' })
  })

  it('trims a value with trailing spaces and leading spaces after the colon', () => {
    const item = parse('plain', '---\nstatus:   done   \n---\nBody')
    expect(item.metadata).toEqual({ status: 'done' })
  })

  it('keeps the last value when a key repeats, and validate names both lines', () => {
    const md = '---\nstatus: open\nstatus: done\n---\nBody'
    const item = parse('plain', md)
    expect(item.metadata).toEqual({ status: 'done' })
    const result = validate({ 'spec.md': md })
    expect(result.errors).toHaveLength(1)
    expect(result.errors[0]).toContain('duplicate key "status"')
    expect(result.errors[0]).toContain('first set on line 2')
  })

  it('does not treat a closing rule with trailing spaces as frontmatter end', () => {
    // A spec.md whose closing --- carries trailing spaces is outside the
    // subset FRONTMATTER_PATTERN accepts; the whole file stays body text.
    const md = '---\ntitle: Nope\n---   \nBody'
    const item = parse('plain', md)
    expect(item.metadata).toBeUndefined()
    expect(item.spec).toBe(md)
  })
})

describe('serialize metadata omission', () => {
  it('omits frontmatter when metadata is an empty object', () => {
    const item: Item = { slug: 'plain', spec: 'Body', metadata: {} }
    expect(serialize(item).spec).toBe('Body')
  })

  it('includes frontmatter when metadata has one empty-valued key', () => {
    // {} is omitted (above) but {status: ''} is a real key the caller set;
    // dropping it would lose the key on the next parse.
    const item: Item = {
      slug: 'plain',
      spec: 'Body',
      metadata: { status: '' },
    }
    expect(serialize(item).spec).toBe('---\nstatus: \n---\nBody')
  })

  it('keeps an empty-string design the caller set', () => {
    expect(serialize({ slug: 'plain', design: '' }).design).toBe('')
  })

  it('omits a tasks file that serializes to nothing but tasks.md only', () => {
    const item: Item = {
      slug: 'plain',
      tasks: [{ title: '   ', done: true, order: 0 }],
    }
    expect(serialize(item)).toEqual({})
  })
})

describe('task list edges', () => {
  it('serializes equal-order tasks in their given order', () => {
    // Array.prototype.sort is stable; equal orders must not shuffle.
    const tasks: Task[] = [
      { title: 'First', done: false, order: 1 },
      { title: 'Second', done: false, order: 1 },
      { title: 'Earlier', done: false, order: 0 },
    ]
    expect(serializeTasks(tasks)).toBe(
      '- [ ] Earlier\n- [ ] First\n- [ ] Second',
    )
  })

  it('parses a task whose title is only brackets and dashes', () => {
    expect(parseTasks('- [ ] [wip] -- draft --')).toEqual([
      { title: '[wip] -- draft --', done: false, order: 0 },
    ])
  })

  it('ignores a checkbox with no title after the space', () => {
    // "- [ ] " has nothing for (.+) to hold once the line is trimmed.
    expect(parseTasks('- [ ] \n- [ ] Real')).toEqual([
      { title: 'Real', done: false, order: 0 },
    ])
  })

  it('does not mutate the caller array when serializing out-of-order tasks', () => {
    const tasks: Task[] = [
      { title: 'B', done: false, order: 2 },
      { title: 'A', done: false, order: 1 },
    ]
    serializeTasks(tasks)
    expect(tasks.map((t) => t.title)).toEqual(['B', 'A'])
  })
})

describe('slugify and kebab edges', () => {
  it('slugifies a title that is nothing but punctuation to empty', () => {
    expect(slugify('!!! ???')).toBe('')
    expect(isKebabCase(slugify('!!! ???'))).toBe(false)
  })

  it('slugifies digits at the start without dropping them', () => {
    expect(slugify('123 go')).toBe('123-go')
    expect(isKebabCase(slugify('123 go'))).toBe(true)
  })

  it('rejects a slug of a single dash and a double dash', () => {
    expect(isKebabCase('-')).toBe(false)
    expect(isKebabCase('a--b')).toBe(false)
    expect(() => parse('-')).toThrow(RangeError)
    expect(() => parse('a--b')).toThrow(RangeError)
  })

  it('slugifies mixed separators to single dashes', () => {
    expect(slugify('a  b__c--d')).toBe('a-b-c-d')
  })
})

describe('validate edges', () => {
  it('warns once per empty file and names design.md too', () => {
    const result = validate({ 'spec.md': '', 'design.md': '   ' })
    expect(result.warnings).toEqual(['spec.md is empty', 'design.md is empty'])
    expect(result.valid).toBe(true)
  })

  it('does not warn about __slug as an empty file', () => {
    const result = validate({ __slug: 'my-spec' })
    expect(result.warnings).toEqual([])
  })

  it('flags a tasks.md with prose but no checkbox as a warning, not an error', () => {
    const result = validate({ 'tasks.md': 'Just prose, no boxes.' })
    expect(result.warnings).toEqual([
      'tasks.md has content but no valid checkboxes',
    ])
    expect(result.valid).toBe(true)
  })

  it('still validates frontmatter when the body is empty', () => {
    const result = validate({ 'spec.md': '---\ntitle: "quoted"\n---\n' })
    expect(result.errors.some((e) => e.includes('quoted value'))).toBe(true)
    expect(result.warnings).toContain('spec.md has frontmatter but no content')
  })
})

describe('empty frontmatter block (#42)', () => {
  const body = '# Login\n\nUsers sign in with email.\n\n---\n\n## Requirements\n- R1\n'
  const spec = `---\n---\n${body}`

  it.each([
    ['LF', spec],
    ['CRLF', spec.replace(/\n/g, '\r\n')],
  ])('keeps the whole text through parse() and serialize() (%s)', (_label, input) => {
    const item = parse('login', input)
    expect(item.metadata).toBeUndefined()
    expect(item.spec).toContain('# Login')
    expect(item.spec).toContain('Users sign in with email.')
    expect(serialize(item).spec).toBe(input.replace(/^---\r?\n---\r?\n/, ''))
  })

  it('---\\n---\\nBody gives Body, and ---\\n--- gives an empty text', () => {
    expect(parse('x', '---\n---\nBody').spec).toBe('Body')
    expect(parse('x', '---\n---').spec).toBe('')
  })

  it('validate() reports no frontmatter error', () => {
    const result = validate({ 'spec.md': spec })
    expect(result.errors.filter((e) => e.includes('frontmatter'))).toEqual([])
  })
})
