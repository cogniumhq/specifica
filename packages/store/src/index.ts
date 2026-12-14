/**
 * @specifica/store - Storage adapter interface for Specifica
 *
 * Defines the contract for any Specifica-compatible storage backend.
 * Implementation-agnostic - no infrastructure dependencies.
 */

import type { Task } from '@specifica/format'

// ─── Core Types ──────────────────────────────────────────────────────────────

/**
 * Stored item representing a feature, task, or routine
 */
export interface StoredItem {
  id: string
  title: string
  slug: string                           // kebab-case, auto-generated
  type: 'task' | 'routine' | 'feature'
  status: 'new' | 'decomposing' | 'in_progress' |
          'waiting_approval' | 'done' | 'archived'
  parentId?: string
  createdAt: number
  updatedAt: number
}

/**
 * Memory item with provenance tracking
 *
 * Handling contract: memory is agent working memory and is returned by
 * `getMemory()` and serialized by `getMemoryAsMarkdown()`, so it is the most
 * likely place a pasted credential ends up. `value` must never hold a Git
 * token or any other secret. Implementations that know the configured
 * {@link GitToken} should refuse or redact (see {@link scrubToken}) a
 * memory value containing it before storing it.
 */
export interface MemoryItem {
  id: string
  category: 'people' | 'preferences' | 'location' | 'work' | 'general'
  key: string
  value: string
  sourceItemId?: string                  // Which item this memory came from
  createdAt: number
}

/**
 * Chat message scoped to an item or global
 */
export interface Message {
  id: string
  itemId: string                         // 'global' for top-bar chat
  role: 'user' | 'assistant'
  content: string
  createdAt: number
}

/**
 * Marker every {@link GitToken} prints as, whichever way it is formatted.
 */
export const REDACTED_TOKEN = '[redacted token]'

const inspectCustom = Symbol.for('nodejs.util.inspect.custom')

/**
 * An opaque Git host access token (e.g. a GitHub PAT).
 *
 * The raw value is held in a private field and cannot be read by accident:
 * `String(token)`, template literals, `JSON.stringify`, `util.inspect` and
 * `console.log` all produce {@link REDACTED_TOKEN}, and spreading or
 * enumerating the object yields no keys. The only way to get the value is
 * {@link GitToken.reveal}, which should be called only where the token is
 * sent to the Git host.
 *
 * Build one with {@link GitToken.from}.
 */
export class GitToken {
  readonly #value: string

  private constructor(value: string) {
    this.#value = value
  }

  /**
   * Wrap a raw token string. This is the migration path for code that used
   * to pass `token: string` in a {@link GitConfig}.
   */
  static from(value: string): GitToken {
    if (typeof value !== 'string' || value.length === 0) {
      throw new TypeError('GitToken.from: token must be a non-empty string')
    }
    return new GitToken(value)
  }

  /**
   * The raw token. Call only at the point the token is sent to the Git host
   * (e.g. an `Authorization` header); never log, store, or return the result.
   */
  reveal(): string {
    return this.#value
  }

  toString(): string {
    return REDACTED_TOKEN
  }

  toJSON(): string {
    return REDACTED_TOKEN
  }

  [Symbol.toPrimitive](): string {
    return REDACTED_TOKEN
  }

  [inspectCustom](): string {
    return REDACTED_TOKEN
  }
}

/**
 * Replace every occurrence of `token`'s raw value in `text` with
 * {@link REDACTED_TOKEN}. Use it on error messages, log lines, and any other
 * string that may have picked up the token (for example an HTTP error body
 * or a remote URL with credentials embedded). The URL-encoded form of the
 * token is scrubbed too.
 */
export function scrubToken(text: string, token: GitToken | undefined | null): string {
  if (!token) return text
  const raw = token.reveal()
  let out = text.split(raw).join(REDACTED_TOKEN)
  const encoded = encodeURIComponent(raw)
  if (encoded !== raw) out = out.split(encoded).join(REDACTED_TOKEN)
  return out
}

/**
 * Git configuration for syncing to repository
 *
 * Handling contract for `token`:
 * - **Write-only.** It is accepted by `configureGit()` and nothing else.
 *   No read or list method of a {@link StorageAdapter} (`getSettings`,
 *   `getMemory`, `getMemoryAsMarkdown`, `getMessages`, ...) returns it, and
 *   implementations must not add one that does.
 * - **Never stored in memory or chat.** It must not be written to
 *   {@link MemoryItem.value}, a {@link Message}, item content, or anything
 *   synced to Git.
 * - **Never logged.** {@link GitToken} prints as {@link REDACTED_TOKEN};
 *   do not defeat that by logging `reveal()`.
 * - **Scrubbed from errors.** Any error or log text that may carry the raw
 *   value (Git host responses, remote URLs) passes through
 *   {@link scrubToken} before it is thrown, logged, or returned.
 * - **Revealed in one place.** Call `reveal()` only where the token is sent
 *   to the Git host.
 */
export interface GitConfig {
  token: GitToken
  repo: string                           // 'owner/repo' format
  rootDir: string                        // '.specifica/', '.clove/', etc.
  branch?: string                        // defaults to repo default branch
}

/**
 * User settings and preferences
 */
export interface UserSettings {
  userId: string
  defaultRootDir?: string                // Default root directory for new projects
  theme?: 'light' | 'dark' | 'system'
  editorPreferences?: {
    fontSize?: number
    tabSize?: number
    wordWrap?: boolean
  }
}

/**
 * Board state derived from items
 */
export interface BoardState {
  columns: {
    id: string
    title: string
    items: StoredItem[]
  }[]
  filters?: {
    type?: string
    status?: string
  }
}

/**
 * Item content files (spec, design, tasks)
 */
export interface ItemContent {
  spec?: string
  design?: string
  tasks?: string
}

/**
 * Filter options for listing items
 */
export interface ItemFilter {
  type?: 'task' | 'routine' | 'feature'
  status?: 'new' | 'decomposing' | 'in_progress' |
           'waiting_approval' | 'done' | 'archived'
  parentId?: string
}

// ─── Storage Adapter Interface ───────────────────────────────────────────────

/**
 * Storage adapter interface for Specifica
 *
 * All methods are async to support various backends:
 * - Cloudflare Durable Objects + SQLite
 * - Local filesystem
 * - PostgreSQL
 * - In-memory (testing)
 *
 * Implementations must not leak infrastructure details.
 */
export interface StorageAdapter {
  // ─── Items (generic — works for todos, features, routines) ───

  /**
   * Create a new item
   */
  createItem(title: string, type?: 'task' | 'routine' | 'feature'): Promise<StoredItem>

  /**
   * Update an existing item
   */
  updateItem(id: string, updates: Partial<StoredItem>): Promise<StoredItem>

  /**
   * Get a single item by ID
   */
  getItem(id: string): Promise<StoredItem | null>

  /**
   * List items with optional filtering
   */
  listItems(filter?: ItemFilter): Promise<StoredItem[]>

  /**
   * Archive an item (soft delete)
   */
  archiveItem(id: string): Promise<void>

  // ─── Content (spec/design/tasks per item) ───

  /**
   * Get all content files for an item
   */
  getContent(itemId: string): Promise<ItemContent>

  /**
   * Update a specific content file for an item
   */
  updateContent(
    itemId: string,
    file: 'spec' | 'design' | 'tasks',
    content: string
  ): Promise<void>

  // ─── Tasks (structured access to tasks.md) ───

  /**
   * Get parsed tasks from an item's tasks.md
   */
  getTasks(itemId: string): Promise<Task[]>

  /**
   * Update the done status of a specific task
   */
  updateTaskStatus(itemId: string, taskOrder: number, done: boolean): Promise<void>

  // ─── Memory (user/project context with provenance) ───

  /**
   * Add a memory item
   */
  addMemory(
    category: MemoryItem['category'],
    key: string,
    value: string,
    sourceItemId?: string
  ): Promise<void>

  /**
   * Get all memory items
   */
  getMemory(): Promise<MemoryItem[]>

  /**
   * Delete a memory item
   */
  deleteMemory(id: string): Promise<void>

  /**
   * Serialize memory to principles.md format
   */
  getMemoryAsMarkdown(): Promise<string>

  // ─── Chat (scoped per item, never synced to git) ───

  /**
   * Add a chat message
   */
  addMessage(
    itemId: string | 'global',
    role: 'user' | 'assistant',
    content: string
  ): Promise<void>

  /**
   * Get chat messages for an item or global chat
   */
  getMessages(itemId: string | 'global', limit?: number): Promise<Message[]>

  // ─── Settings ───

  /**
   * Get user settings
   */
  getSettings(): Promise<UserSettings>

  /**
   * Update user settings
   */
  updateSettings(updates: Partial<UserSettings>): Promise<void>

  // ─── Board state (derived from items) ───

  /**
   * Get board state with columns derived from items
   */
  getBoardState(): Promise<BoardState>

  // ─── Git sync ───

  /**
   * Configure Git sync settings. The token is write-only: see the handling
   * contract on {@link GitConfig}.
   */
  configureGit(config: GitConfig): Promise<void>

  /**
   * Sync a single item to Git
   */
  syncToGit(itemId: string): Promise<void>

  /**
   * Sync all items to Git
   */
  syncAllToGit(): Promise<void>
}

// ─── Re-exports from @specifica/format ──────────────────────────────────────

export type { Task } from '@specifica/format'
