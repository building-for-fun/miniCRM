import { describe, expect, test } from 'vitest'
import { createIdMap, resolveId } from './import-mapping'

describe('import ID mapping', () => {
  test('allocates a distinct destination ID for every source ID', () => {
    const map = createIdMap([{ id: 'org-a' }, { id: 'org-b' }], 'organization')

    expect(map.size).toBe(2)
    expect(map.get('org-a')).toBeTruthy()
    expect(map.get('org-b')).toBeTruthy()
    expect(map.get('org-a')).not.toBe(map.get('org-b'))
    expect(map.get('org-a')).not.toBe('org-a')
  })

  test('rejects duplicate source IDs', () => {
    expect(() =>
      createIdMap([{ id: 'duplicate' }, { id: 'duplicate' }], 'contact')
    ).toThrow(/Duplicate contact id/)
  })

  test('resolves relationships by source ID when display names are identical', () => {
    const map = new Map([
      ['contact-a', 'new-contact-a'],
      ['contact-b', 'new-contact-b'],
    ])

    expect(resolveId(map, 'contact-a', 'contact', 'lead-a')).toBe('new-contact-a')
    expect(resolveId(map, 'contact-b', 'contact', 'lead-b')).toBe('new-contact-b')
  })

  test('rejects missing relationship references', () => {
    expect(() =>
      resolveId(new Map(), 'missing-org', 'organization', 'contact-a')
    ).toThrow(/Missing organization reference/)
  })
})
