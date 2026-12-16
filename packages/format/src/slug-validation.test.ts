import { describe, expect, it } from 'vitest'
import { parse, validate } from './index'

describe('directory slugs', () => {
  it.each(['My Spec', 'two--words', ''])(
    'reports an invalid supplied slug consistently (%j)',
    (slug) => {
      expect(() => parse(slug)).toThrow(RangeError)
      const result = validate({ __slug: slug })
      expect(result.valid).toBe(false)
      expect(result.errors).toHaveLength(1)
      expect(result.errors[0]).toContain('Directory name must be kebab-case')
    }
  )

  it('preserves a valid directory slug even when no files are present', () => {
    expect(parse('my-spec-2')).toEqual({ slug: 'my-spec-2' })
    expect(validate({ __slug: 'my-spec-2' }).valid).toBe(true)
  })

  it('allows files to be validated without directory metadata', () => {
    expect(validate({ 'tasks.md': '- [ ] Example' })).toEqual({
      valid: true,
      errors: [],
      warnings: []
    })
  })
})
