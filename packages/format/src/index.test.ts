import { describe, it, expect } from 'vitest'
import {
  parseTasks,
  serializeTasks,
  parse,
  serialize,
  validate,
  slugify,
  isKebabCase,
  type Task,
  type Item
} from './index.js'

describe('parseTasks', () => {
  it('should parse basic checkboxes', () => {
    const md = `- [ ] Task one\n- [x] Task two\n- [ ] Task three`
    const tasks = parseTasks(md)

    expect(tasks).toHaveLength(3)
    expect(tasks[0]).toEqual({ title: 'Task one', done: false, order: 0 })
    expect(tasks[1]).toEqual({ title: 'Task two', done: true, order: 1 })
    expect(tasks[2]).toEqual({ title: 'Task three', done: false, order: 2 })
  })

  it('should handle empty content', () => {
    expect(parseTasks('')).toEqual([])
  })

  it('should ignore non-checkbox lines', () => {
    const md = `# Header\n- [ ] Valid task\nNormal text\n- [x] Another task`
    const tasks = parseTasks(md)

    expect(tasks).toHaveLength(2)
    expect(tasks[0].title).toBe('Valid task')
    expect(tasks[1].title).toBe('Another task')
  })

  it('should handle malformed checkboxes gracefully', () => {
    const md = `- [] Missing space\n- [ ] Valid\n-[ ] No space before bracket`
    const tasks = parseTasks(md)

    expect(tasks).toHaveLength(1)
    expect(tasks[0].title).toBe('Valid')
  })

  it('should parse uppercase [X] as done (GitHub renders it done)', () => {
    const tasks = parseTasks('- [X] Done')

    expect(tasks).toHaveLength(1)
    expect(tasks[0].done).toBe(true)
  })

  it('should trim whitespace from titles', () => {
    const md = `- [ ]   Lots of spaces   `
    const tasks = parseTasks(md)

    expect(tasks[0].title).toBe('Lots of spaces')
  })
})

describe('serializeTasks', () => {
  it('should serialize tasks to markdown', () => {
    const tasks: Task[] = [
      { title: 'First', done: false, order: 0 },
      { title: 'Second', done: true, order: 1 },
      { title: 'Third', done: false, order: 2 }
    ]

    const md = serializeTasks(tasks)
    expect(md).toBe('- [ ] First\n- [x] Second\n- [ ] Third')
  })

  it('should handle empty array', () => {
    expect(serializeTasks([])).toBe('')
  })

  it('should sort by order', () => {
    const tasks: Task[] = [
      { title: 'Third', done: false, order: 2 },
      { title: 'First', done: false, order: 0 },
      { title: 'Second', done: false, order: 1 }
    ]

    const md = serializeTasks(tasks)
    expect(md).toBe('- [ ] First\n- [ ] Second\n- [ ] Third')
  })

  it('should not mutate the caller array', () => {
    const tasks: Task[] = [
      { title: 'B', done: false, order: 1 },
      { title: 'A', done: false, order: 0 }
    ]

    serializeTasks(tasks)
    expect(tasks.map(t => t.title)).toEqual(['B', 'A'])
  })

  // #14: parseTasks trims titles, so a title that is empty after trimming can never
  // come back from a read. Writing it as "- [ ] " made a file validate() flags.
  it('skips tasks whose title is empty after trimming, and trims the rest', () => {
    const tasks: Task[] = [
      { title: '', done: false, order: 0 },
      { title: '  Keep me  ', done: true, order: 1 },
      { title: '   ', done: false, order: 2 }
    ]

    expect(serializeTasks(tasks)).toBe('- [x] Keep me')
  })
})

describe('parse and serialize roundtrip', () => {
  it('should roundtrip complete item', () => {
    const specMd = '# Feature\n\nThis is a spec.'
    const designMd = '# Design\n\nImplementation details.'
    const tasksMd = '- [ ] Task 1\n- [x] Task 2'

    const item = parse('my-feature', specMd, designMd, tasksMd)
    const serialized = serialize(item)

    expect(item.slug).toBe('my-feature')
    expect(item.spec).toBe(specMd)
    expect(item.design).toBe(designMd)
    expect(item.tasks).toHaveLength(2)

    expect(serialized.spec).toBe(specMd)
    expect(serialized.design).toBe(designMd)
    expect(serialized.tasks).toBe(tasksMd)
  })

  it('should handle optional files', () => {
    const item = parse('minimal', undefined, undefined, '- [ ] Only tasks')

    expect(item.spec).toBeUndefined()
    expect(item.design).toBeUndefined()
    expect(item.tasks).toHaveLength(1)

    const serialized = serialize(item)
    expect(serialized.spec).toBeUndefined()
    expect(serialized.design).toBeUndefined()
    expect(serialized.tasks).toBe('- [ ] Only tasks')
  })

  it('should handle frontmatter in spec.md', () => {
    const specWithFrontmatter = `---
version: 1.0
status: draft
---
# Content

Body text.`

    const item = parse('feature', specWithFrontmatter)

    expect(item.metadata).toEqual({ version: '1.0', status: 'draft' })
    expect(item.spec).toBe('# Content\n\nBody text.')

    const serialized = serialize(item)
    expect(serialized.spec).toContain('---')
    expect(serialized.spec).toContain('version: 1.0')
    expect(serialized.spec).toContain('# Content')
  })

  it('should handle CRLF frontmatter in spec.md', () => {
    const item = parse('feature', '---\r\nversion: 1.0\r\n---\r\n# Content')

    expect(item.metadata).toEqual({ version: '1.0' })
    expect(item.spec).toBe('# Content')
  })

  it('should read frontmatter after a UTF-8 byte order mark (#10)', () => {
    const item = parse('feature', '\uFEFF---\nversion: 1.0\n---\n# Content')

    expect(item.metadata).toEqual({ version: '1.0' })
    expect(item.spec).toBe('# Content')
  })

  it('should read CRLF frontmatter after a byte order mark (#10)', () => {
    const item = parse('feature', '\uFEFF---\r\nversion: 1.0\r\n---\r\n# Content')

    expect(item.metadata).toEqual({ version: '1.0' })
    expect(item.spec).toBe('# Content')
  })

  it('should leave content without frontmatter unchanged, byte order mark included', () => {
    const item = parse('simple', '\uFEFF# Just content')

    expect(item.metadata).toBeUndefined()
    expect(item.spec).toBe('\uFEFF# Just content')
  })

  it('reads a frontmatter-only spec.md with no final newline (#30)', () => {
    // Editors/tools often trim the trailing newline. The closing `---` at
    // end of input must still close the frontmatter, exactly as it does
    // when the file ends in a newline (#30).
    const noNl = '---\nstatus: draft\nowner: gowri\n---'
    const item = parse('my-item', noNl)

    expect(item.metadata).toEqual({ status: 'draft', owner: 'gowri' })
    expect(item.spec).toBe('')
  })

  it('reads CRLF frontmatter-only spec.md with no final newline (#30)', () => {
    const item = parse('my-item', '---\r\nstatus: draft\r\nowner: gowri\r\n---')

    expect(item.metadata).toEqual({ status: 'draft', owner: 'gowri' })
    expect(item.spec).toBe('')
  })

  it('still treats a body that merely starts with --- as body text (#30)', () => {
    // No closing `---` line: not frontmatter, so the whole file is content.
    const source = '---\nstatus: draft\n# Not frontmatter: no closing ---'
    const item = parse('my-item', source)

    expect(item.metadata).toBeUndefined()
    expect(item.spec).toBe(source)
  })

  it('should handle item without frontmatter', () => {
    const spec = '# Just content'
    const item = parse('simple', spec)

    expect(item.metadata).toBeUndefined()
    expect(item.spec).toBe(spec)

    const serialized = serialize(item)
    expect(serialized.spec).toBe(spec)
  })

  it('should not serialize empty tasks array', () => {
    const item: Item = {
      slug: 'empty-tasks',
      spec: 'Content',
      tasks: []
    }

    const serialized = serialize(item)
    expect(serialized.tasks).toBeUndefined()
  })
})

describe('write then read then validate (#14)', () => {
  it('does not write a tasks.md that its own validator warns about', () => {
    const item: Item = {
      slug: 'empty-titles',
      spec: '# Spec',
      tasks: [
        { title: 'Real task', done: false, order: 0 },
        { title: '  ', done: false, order: 1 }
      ]
    }

    const files = serialize(item)
    expect(files.tasks).toBe('- [ ] Real task')
    const result = validate({ __slug: item.slug, 'spec.md': files.spec!, 'tasks.md': files.tasks! })
    expect(result.warnings).toEqual([])
    expect(parse(item.slug, files.spec, undefined, files.tasks).tasks).toEqual([
      { title: 'Real task', done: false, order: 0 }
    ])
  })

  it('omits tasks.md when every title is empty', () => {
    const files = serialize({ slug: 'none', tasks: [{ title: '', done: false, order: 0 }] })
    expect(files.tasks).toBeUndefined()
  })
})

describe('validate', () => {
  it('should validate kebab-case directory names', () => {
    const result = validate({ __slug: 'valid-feature-name' })
    expect(result.valid).toBe(true)
    expect(result.errors).toHaveLength(0)
  })

  it('should reject non-kebab-case names', () => {
    const result = validate({ __slug: 'Invalid_Name' })
    expect(result.valid).toBe(false)
    expect(result.errors).toContain('Directory name must be kebab-case: Invalid_Name')
  })

  it('should reject camelCase', () => {
    const result = validate({ __slug: 'camelCase' })
    expect(result.valid).toBe(false)
  })

  it('should warn about empty files', () => {
    const result = validate({
      __slug: 'my-feature',
      'spec.md': '',
      'design.md': 'Content'
    })

    expect(result.valid).toBe(true)
    expect(result.warnings).toContain('spec.md is empty')
  })

  it('should warn about tasks.md with no checkboxes', () => {
    const result = validate({
      __slug: 'my-feature',
      'tasks.md': 'Just some text without checkboxes'
    })

    expect(result.valid).toBe(true)
    expect(result.warnings).toContain('tasks.md has content but no valid checkboxes')
  })

  it('should warn about frontmatter with no content', () => {
    const result = validate({
      __slug: 'my-feature',
      'spec.md': '---\nversion: 1.0\n---\n'
    })

    expect(result.valid).toBe(true)
    expect(result.warnings).toContain('spec.md has frontmatter but no content')
  })

  it('warns about frontmatter with no content when there is no final newline (#30)', () => {
    // Same warning as the newline-terminated form; validate() shares the
    // frontmatter pattern with parse(), so it must see the frontmatter too.
    const noNl = '---\nstatus: draft\nowner: gowri\n---'
    const withNl = validate({ __slug: 'my-feature', 'spec.md': noNl + '\n' })
    const result = validate({ __slug: 'my-feature', 'spec.md': noNl })

    expect(result.valid).toBe(true)
    expect(result.errors).toEqual([])
    expect(result.warnings).toContain('spec.md has frontmatter but no content')
    expect(result.warnings).toEqual(withNl.warnings)
  })

  it('validates frontmatter subset errors with no final newline (#30)', () => {
    // frontmatterErrors() uses the same pattern: a quoted value in a
    // frontmatter-only file without a final newline is still reported.
    const result = validate({
      __slug: 'my-feature',
      'spec.md': '---\ntitle: "Quoted"\n---'
    })

    expect(result.valid).toBe(false)
    expect(result.errors).toEqual([
      'spec.md frontmatter line 2: quoted value for "title" (quotes would be kept literally; write the value unquoted)'
    ])
    expect(result.warnings).toContain('spec.md has frontmatter but no content')
  })

  it('should accept valid structure', () => {
    const result = validate({
      __slug: 'my-feature',
      'spec.md': '# Spec',
      'design.md': '# Design',
      'tasks.md': '- [ ] Task'
    })

    expect(result.valid).toBe(true)
    expect(result.errors).toHaveLength(0)
    expect(result.warnings).toHaveLength(0)
  })
})

describe('slugify', () => {
  it('should convert to kebab-case', () => {
    expect(slugify('My Feature Name')).toBe('my-feature-name')
  })

  it('should handle special characters', () => {
    expect(slugify('Feature #1: User Auth!')).toBe('feature-1-user-auth')
  })

  it('should remove leading/trailing dashes', () => {
    expect(slugify('  Feature  ')).toBe('feature')
  })

  it('should collapse multiple dashes', () => {
    expect(slugify('Multiple   Spaces')).toBe('multiple-spaces')
  })

  it('should strip accents from letters', () => {
    expect(slugify('Résumé upload')).toBe('resume-upload')
  })

  it('should handle umlauts', () => {
    expect(slugify('Über uns')).toBe('uber-uns')
  })

  it('should handle tilde letters', () => {
    expect(slugify('Año nuevo')).toBe('ano-nuevo')
  })

  it('should handle mixed accents', () => {
    expect(slugify('Crème brûlée')).toBe('creme-brulee')
  })
})

describe('isKebabCase', () => {
  it('should accept valid kebab-case', () => {
    expect(isKebabCase('valid-feature')).toBe(true)
    expect(isKebabCase('my-feature-123')).toBe(true)
    expect(isKebabCase('feature')).toBe(true)
  })

  it('should reject invalid formats', () => {
    expect(isKebabCase('camelCase')).toBe(false)
    expect(isKebabCase('PascalCase')).toBe(false)
    expect(isKebabCase('snake_case')).toBe(false)
    expect(isKebabCase('UPPERCASE')).toBe(false)
    expect(isKebabCase('has spaces')).toBe(false)
    expect(isKebabCase('-leading-dash')).toBe(false)
    expect(isKebabCase('trailing-dash-')).toBe(false)
  })
})

describe('frontmatter subset (#12)', () => {
  const spec = (frontmatter: string) => `---\n${frontmatter}\n---\n# Content`
  const errorsFor = (frontmatter: string) =>
    validate({ __slug: 'my-feature', 'spec.md': spec(frontmatter) }).errors

  it('parses valid flat frontmatter exactly as before', () => {
    const source = spec('title: My feature\nversion: 1.0\nowner: team-a\nurl: https://example.com/a:b')
    const item = parse('feature', source)

    expect(item.metadata).toEqual({
      title: 'My feature',
      version: '1.0',
      owner: 'team-a',
      url: 'https://example.com/a:b'
    })
    expect(item.spec).toBe('# Content')
    expect(serialize(item).spec).toBe(source)
    expect(validate({ 'spec.md': source }).errors).toEqual([])
  })

  it('reports duplicate keys with both lines; parse still takes the last', () => {
    const fm = 'title: one\nstatus: draft\ntitle: two'
    expect(parse('f', spec(fm)).metadata).toEqual({ title: 'two', status: 'draft' })
    expect(errorsFor(fm)).toEqual([
      'spec.md frontmatter line 4: duplicate key "title" (first set on line 2)'
    ])
  })

  it('reports quoted values', () => {
    expect(errorsFor('title: "[a, b]"\nnote: \'x\'')).toEqual([
      'spec.md frontmatter line 2: quoted value for "title" (quotes would be kept literally; write the value unquoted)',
      'spec.md frontmatter line 3: quoted value for "note" (quotes would be kept literally; write the value unquoted)'
    ])
  })

  it('reports nested maps as indented lines', () => {
    expect(errorsFor('owner:\n  name: a\n\tteam: b')).toEqual([
      'spec.md frontmatter line 3: indented line (nested values are not supported): name: a',
      'spec.md frontmatter line 4: indented line (nested values are not supported): team: b'
    ])
  })

  it('reports list items', () => {
    expect(errorsFor('tags:\n- one\n-')).toEqual([
      'spec.md frontmatter line 3: list item (lists are not supported): - one',
      'spec.md frontmatter line 4: list item (lists are not supported): -'
    ])
  })

  it('reports block scalars', () => {
    expect(errorsFor('summary: |\nnotes: >-')).toEqual([
      'spec.md frontmatter line 2: block scalar for "summary" (multi-line values are not supported)',
      'spec.md frontmatter line 3: block scalar for "notes" (multi-line values are not supported)'
    ])
  })

  it('reports flow collections', () => {
    expect(errorsFor('tags: [a, b]\nowner: {name: a}')).toEqual([
      'spec.md frontmatter line 2: flow collection for "tags" (lists and maps are not supported)',
      'spec.md frontmatter line 3: flow collection for "owner" (lists and maps are not supported)'
    ])
  })

  it('reports non-blank lines with no colon', () => {
    expect(errorsFor('title: a\njust text\n: no key')).toEqual([
      'spec.md frontmatter line 3: expected "key: value": just text',
      'spec.md frontmatter line 4: expected "key: value": : no key'
    ])
  })

  it('skips comment lines in parse and validate', () => {
    const fm = '# note: not a key\ntitle: a\n  # indented comment: also skipped'
    expect(parse('f', spec(fm)).metadata).toEqual({ title: 'a' })
    expect(errorsFor(fm)).toEqual([])
  })

  it('counts lines correctly with CRLF and ignores blank lines', () => {
    const source = '---\r\ntitle: a\r\n\r\ntitle: b\r\n---\r\n# Content'
    expect(validate({ 'spec.md': source }).errors).toEqual([
      'spec.md frontmatter line 4: duplicate key "title" (first set on line 2)'
    ])
  })

  it('flags a serialized value the writer cannot round-trip', () => {
    const out = serialize({ slug: 'f', spec: '# Content', metadata: { note: 'line one\n  line two' } })
    expect(validate({ 'spec.md': out.spec! }).valid).toBe(false)
  })

  it('gives the same errors, with the same line numbers, when spec.md starts with a BOM (#29)', () => {
    // A UTF-8 byte order mark is not a line, so validate() must look past it
    // the way parse() already does (#10) instead of skipping frontmatter
    // entirely and reporting the mangled values as valid.
    const bomErrors = (frontmatter: string) =>
      validate({ 'spec.md': `\uFEFF${spec(frontmatter)}` }).errors

    expect(bomErrors('title: "Quoted"')).toEqual(errorsFor('title: "Quoted"'))
    expect(bomErrors('owner:\n  name: a')).toEqual(errorsFor('owner:\n  name: a'))
    expect(bomErrors('title: one\ntitle: two')).toEqual(errorsFor('title: one\ntitle: two'))
    expect(bomErrors('title: "Quoted"')).toEqual([
      'spec.md frontmatter line 2: quoted value for "title" (quotes would be kept literally; write the value unquoted)'
    ])
  })

  it('keeps a valid BOM-prefixed spec.md valid (#29)', () => {
    const result = validate({ 'spec.md': '\uFEFF---\ntitle: fine\n---\nBody\n' })
    expect(result).toEqual({ valid: true, errors: [], warnings: [] })
  })

  it('applies the BOM rule with CRLF line endings too (#29)', () => {
    const source = '\uFEFF---\r\ntitle: "Quoted"\r\n---\r\nBody\r\n'
    expect(validate({ 'spec.md': source }).errors).toEqual(
      validate({ 'spec.md': source.slice(1) }).errors
    )
    expect(validate({ 'spec.md': source }).errors).toEqual([
      'spec.md frontmatter line 2: quoted value for "title" (quotes would be kept literally; write the value unquoted)'
    ])
  })

  it('leaves a double BOM unmatched in both parse and validate (#29)', () => {
    // Only one leading BOM is looked past; a second one means there is no
    // frontmatter block at the very start of the file, so parse() treats the
    // whole file as content and validate() agrees there is nothing to check.
    const source = '\uFEFF\uFEFF---\ntitle: "Quoted"\n---\nBody\n'
    const item = parse('f', source)
    expect(item.metadata).toBeUndefined()
    expect(item.spec).toBe(source)
    expect(validate({ 'spec.md': source }).errors).toEqual([])
  })
})
