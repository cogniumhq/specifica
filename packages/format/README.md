# @specifica/format

Pure TypeScript parser and serializer for the [Specifica format](https://specifica.org).

## Installation

```bash
npm install @specifica/format
```

## Usage

```typescript
import { parse, serialize, parseTasks, serializeTasks } from '@specifica/format'

// Parse an item from markdown files
const item = parse(
  'my-feature',
  '# Feature\n\nDescription here.',  // spec.md
  '# Design\n\nImplementation.',     // design.md
  '- [ ] Task 1\n- [x] Task 2'       // tasks.md
)

console.log(item.slug)        // 'my-feature'
console.log(item.spec)        // '# Feature...'
console.log(item.tasks)       // [{ title: 'Task 1', done: false, order: 0 }, ...]

// Serialize back to markdown
const files = serialize(item)
console.log(files.spec)       // '# Feature...'
console.log(files.tasks)      // '- [ ] Task 1\n- [x] Task 2'

// Work with tasks directly
const tasks = parseTasks('- [ ] Do this\n- [x] Done')
console.log(tasks[0])         // { title: 'Do this', done: false, order: 0 }

const markdown = serializeTasks(tasks)
console.log(markdown)         // '- [ ] Do this\n- [x] Done'
```

## API

### `parse(slug, spec?, design?, tasks?): Item`

Parse a Specifica item from its Markdown files, all of which are optional. Pass the
existing kebab-case directory name as `slug`; an invalid slug throws a
`RangeError`. To create a slug from a title for a new item, call `slugify(title)`
first.

### `serialize(item): { spec?, design?, tasks? }`

Serialize an Item back to markdown files.

### `parseTasks(tasksMd): Task[]`

Parse tasks.md checkboxes into structured Task array.

### `serializeTasks(tasks): string`

Serialize Task array back to markdown checkboxes.

### `validate(files): ValidationResult`

Validate directory structure and content. Pass the directory name in the optional
`__slug` key to include it in validation. If the key is omitted, only the file
contents are checked.

### `slugify(title): string`

Convert a title to kebab-case slug.

### `isKebabCase(str): boolean`

Check if a string is valid kebab-case.

## Types

```typescript
interface Item {
  slug: string
  spec?: string
  design?: string
  tasks?: Task[]
  metadata?: Record<string, string>
}

interface Task {
  title: string
  done: boolean
  order: number
}

interface ValidationResult {
  valid: boolean
  errors: string[]
  warnings: string[]
}
```

## Frontmatter

`spec.md` may start with frontmatter between `---` lines. It is a flat
`key: value` subset of YAML:

```markdown
---
status: draft
owner: team-a
---
```

- one line per key, starting at column 0
- values are unquoted strings, taken verbatim to the end of the line
- no nesting, lists (`- x`, `[a, b]`), maps (`{a: b}`), quotes or multi-line
  values (`|`, `>`)
- lines starting with `#` are comments and are skipped
- a block with text but no `key: value` line is not frontmatter: `parse()`
  leaves it in the content, so a heading between two `---` is kept

`parse()` stays lenient and never throws. `validate()` reports an error, naming
the line, for anything outside the subset: duplicate keys, indented lines,
list items, quoted values, block scalars, flow collections and lines with no
`key: value`. `serialize()` writes values verbatim, so a value containing a
newline does not round-trip; `validate()` on the serialized `spec.md` reports it.

## Features

- **Pure TypeScript** - No dependencies
- **Frontmatter support** - Optional flat `key: value` metadata in spec.md (see [Frontmatter](#frontmatter))
- **Graceful parsing** - Handles malformed content
- **Roundtrip safe** - Parse and serialize without data loss
- **~200 lines** - Small, focused, maintainable

## License

MIT
