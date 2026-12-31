/**
 * @specifica/format - Pure TypeScript parser and serializer for the Specifica format
 */

// ─── Types ───────────────────────────────────────────────────────────────────

export interface Task {
  title: string
  done: boolean
  order: number
}

export interface Item {
  slug: string
  spec?: string
  design?: string
  tasks?: Task[]
  metadata?: Record<string, string>
}

export interface ValidationResult {
  valid: boolean
  errors: string[]
  warnings: string[]
}

// ─── Task Parsing ────────────────────────────────────────────────────────────

const CHECKBOX_PATTERN = /^- \[([ xX])\] (.+)$/

/**
 * Parse tasks.md markdown into structured Task array
 * Handles GitHub-Flavored Markdown checkbox format: - [ ], - [x] or - [X]
 */
export function parseTasks(tasksMd: string): Task[] {
  const lines = tasksMd.split('\n')
  const tasks: Task[] = []
  let order = 0

  for (const line of lines) {
    const trimmed = line.trim()
    const match = trimmed.match(CHECKBOX_PATTERN)

    if (match) {
      const [, checkbox, title] = match
      tasks.push({
        title: title.trim(),
        done: checkbox.toLowerCase() === 'x',
        order: order++
      })
    }
  }

  return tasks
}

/**
 * Serialize Task array back to tasks.md markdown.
 * Titles are trimmed, as parseTasks reads them; a task whose title is empty after
 * trimming is skipped, since "- [ ] " is not a checkbox parseTasks can read back.
 */
export function serializeTasks(tasks: Task[]): string {
  return [...tasks]
    .sort((a, b) => a.order - b.order)
    .map(task => ({ done: task.done, title: task.title.trim() }))
    .filter(task => task.title !== '')
    .map(task => `- [${task.done ? 'x' : ' '}] ${task.title}`)
    .join('\n')
}

// ─── Frontmatter ─────────────────────────────────────────────────────────────

const FRONTMATTER_PATTERN = /^---(?:\r?\n(?!---(?:\r?\n|$))([\s\S]*?))?\r?\n---(?:\r?\n|$)([\s\S]*)$/
// The closing delimiter may end the input: a frontmatter-only file saved
// without a final newline (editors/tools trim it) still has frontmatter
// (#30). The body group is then empty, as after a trailing newline.

/**
 * Remove a leading UTF-8 byte order mark (Windows editors, some copy-paste),
 * for frontmatter matching only. The BOM sits before the opening `---` and
 * is never content, so both extractFrontmatter() and frontmatterErrors()
 * look past it through this one helper — using two copies is how #29
 * happened: parse() read the frontmatter while validate() silently skipped
 * checking it. Content without frontmatter is returned unchanged, BOM
 * included, by the callers.
 */
function stripFrontmatterBom(content: string): string {
  return content.replace(/^\uFEFF/, '')
}

/**
 * Extract frontmatter from markdown content
 * Returns [metadata, content without frontmatter]
 *
 * Frontmatter is a flat `key: value` subset of YAML: one line per key,
 * unquoted string values, no nesting, lists, quotes or multi-line values.
 * Parsing stays lenient (it never throws); validate() reports anything
 * outside the subset via frontmatterErrors(). A block with text but no
 * `key: value` line is not frontmatter: it stays in the content.
 */
function extractFrontmatter(content: string): [Record<string, string> | undefined, string] {
  const match = stripFrontmatterBom(content).match(FRONTMATTER_PATTERN)

  if (!match) {
    return [undefined, content]
  }

  const [, yamlBlock, body] = match
  const metadata: Record<string, string> = {}

  // Simple YAML parser for key: value pairs (an empty block has none)
  const lines = (yamlBlock ?? '').split('\n')
  for (const line of lines) {
    if (isFrontmatterComment(line)) continue
    const colonIndex = line.indexOf(':')
    if (colonIndex > 0) {
      const key = line.slice(0, colonIndex).trim()
      const value = line.slice(colonIndex + 1).trim()
      metadata[key] = value
    }
  }

  if (Object.keys(metadata).length > 0) return [metadata, body]
  // No key: value line. What is between the two `---` may be the author's own
  // text (a heading between two rules), so keep it: only an empty or blank
  // block is dropped.
  return [undefined, lines.every((line) => line.trim() === '') ? body : content]
}

function isFrontmatterComment(line: string): boolean {
  return line.trimStart().startsWith('#')
}

/**
 * Report every frontmatter line outside the flat `key: value` subset.
 * Line numbers count from the opening `---` (line 1) of the file.
 */
function frontmatterErrors(filename: string, content: string): string[] {
  const match = stripFrontmatterBom(content).match(FRONTMATTER_PATTERN)
  if (!match) return []

  const errors: string[] = []
  const firstLineOf = new Map<string, number>()
  const lines = (match[1] ?? '').split('\n')

  lines.forEach((rawLine, index) => {
    const line = rawLine.replace(/\r$/, '')
    const lineNo = index + 2
    const at = `${filename} frontmatter line ${lineNo}`

    if (line.trim() === '' || isFrontmatterComment(line)) return

    if (/^\s/.test(line)) {
      errors.push(`${at}: indented line (nested values are not supported): ${line.trim()}`)
      return
    }
    if (/^-(\s|$)/.test(line)) {
      errors.push(`${at}: list item (lists are not supported): ${line}`)
      return
    }

    const colonIndex = line.indexOf(':')
    if (colonIndex <= 0) {
      errors.push(`${at}: expected "key: value": ${line}`)
      return
    }

    const key = line.slice(0, colonIndex).trim()
    const value = line.slice(colonIndex + 1).trim()

    const firstLine = firstLineOf.get(key)
    if (firstLine !== undefined) {
      errors.push(`${at}: duplicate key "${key}" (first set on line ${firstLine})`)
    } else {
      firstLineOf.set(key, lineNo)
    }

    if (value.startsWith('"') || value.startsWith("'")) {
      errors.push(`${at}: quoted value for "${key}" (quotes would be kept literally; write the value unquoted)`)
    } else if (value.startsWith('|') || value.startsWith('>')) {
      errors.push(`${at}: block scalar for "${key}" (multi-line values are not supported)`)
    } else if (value.startsWith('[') || value.startsWith('{')) {
      errors.push(`${at}: flow collection for "${key}" (lists and maps are not supported)`)
    }
  })

  return errors
}

/**
 * Add frontmatter to markdown content
 *
 * Values are written verbatim as `key: value`. A value containing a newline,
 * or one validate() would flag (quoted, `[...]`, `|`...), does not round-trip;
 * validate() on the serialized spec.md reports it.
 */
function addFrontmatter(metadata: Record<string, string>, content: string): string {
  const yamlLines = Object.entries(metadata)
    .map(([key, value]) => `${key}: ${value}`)
    .join('\n')

  return `---\n${yamlLines}\n---\n${content}`
}

// ─── Parse & Serialize ───────────────────────────────────────────────────────

/**
 * Parse Specifica item from markdown files
 * All files are optional.
 * @throws {RangeError} If the directory slug is not kebab-case.
 */
export function parse(
  slug: string,
  specMd?: string,
  designMd?: string,
  tasksMd?: string
): Item {
  if (!isKebabCase(slug)) {
    throw new RangeError(`Directory name must be kebab-case: ${slug}`)
  }

  const item: Item = { slug }

  // Parse spec.md with optional frontmatter
  if (specMd !== undefined) {
    const [metadata, content] = extractFrontmatter(specMd)
    item.spec = content
    if (metadata) {
      item.metadata = metadata
    }
  }

  // Parse design.md (raw markdown)
  if (designMd !== undefined) {
    item.design = designMd
  }

  // Parse tasks.md (structured)
  if (tasksMd !== undefined) {
    item.tasks = parseTasks(tasksMd)
  }

  return item
}

/**
 * Serialize Item back to markdown files
 * Returns only the files that have content
 */
export function serialize(item: Item): {
  spec?: string
  design?: string
  tasks?: string
} {
  const result: { spec?: string; design?: string; tasks?: string } = {}

  // Serialize spec.md with optional frontmatter
  if (item.spec !== undefined) {
    if (item.metadata && Object.keys(item.metadata).length > 0) {
      result.spec = addFrontmatter(item.metadata, item.spec)
    } else {
      result.spec = item.spec
    }
  }

  // Serialize design.md
  if (item.design !== undefined) {
    result.design = item.design
  }

  // Serialize tasks.md
  if (item.tasks !== undefined) {
    const tasks = serializeTasks(item.tasks)
    if (tasks !== '') {
      result.tasks = tasks
    }
  }

  return result
}

// ─── Validation ──────────────────────────────────────────────────────────────

const KEBAB_CASE_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/

/**
 * Validate Specifica directory structure and content
 */
export function validate(files: Record<string, string>): ValidationResult {
  const errors: string[] = []
  const warnings: string[] = []

  // Check for directory name (slug)
  const slug = files['__slug']
  if (slug !== undefined && !isKebabCase(slug)) {
    errors.push(`Directory name must be kebab-case: ${slug}`)
  }

  // Validate spec.md frontmatter if present
  if (files['spec.md']) {
    const [metadata, content] = extractFrontmatter(files['spec.md'])
    if (metadata && content.trim() === '') {
      warnings.push('spec.md has frontmatter but no content')
    }
    errors.push(...frontmatterErrors('spec.md', files['spec.md']))
  }

  // Validate tasks.md format
  if (files['tasks.md']) {
    const tasks = parseTasks(files['tasks.md'])
    if (tasks.length === 0 && files['tasks.md'].trim() !== '') {
      warnings.push('tasks.md has content but no valid checkboxes')
    }
  }

  // Check for empty files
  for (const [filename, content] of Object.entries(files)) {
    if (filename !== '__slug' && content.trim() === '') {
      warnings.push(`${filename} is empty`)
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings
  }
}

// ─── Utilities ───────────────────────────────────────────────────────────────

/**
 * Convert a title to kebab-case slug
 */
export function slugify(title: string): string {
  return title
    .normalize('NFKD')
    .replace(new RegExp('[\\u0300-\\u036f]', 'g'), '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

/**
 * Check if a string is valid kebab-case
 */
export function isKebabCase(str: string): boolean {
  return KEBAB_CASE_PATTERN.test(str)
}
