import assert from 'node:assert/strict'
import test from 'node:test'
import { createIdMap, resolveId } from './import-mapping'

test('createIdMap allocates a distinct destination ID for every source ID', () => {
  const map = createIdMap([{ id: 'org-a' }, { id: 'org-b' }], 'organization')

  assert.equal(map.size, 2)
  assert.ok(map.get('org-a'))
  assert.ok(map.get('org-b'))
  assert.notEqual(map.get('org-a'), map.get('org-b'))
  assert.notEqual(map.get('org-a'), 'org-a')
})

test('createIdMap rejects duplicate source IDs', () => {
  assert.throws(
    () => createIdMap([{ id: 'duplicate' }, { id: 'duplicate' }], 'contact'),
    /Duplicate contact id/
  )
})

test('resolveId resolves by source ID even when display names are identical', () => {
  const map = new Map([
    ['contact-a', 'new-contact-a'],
    ['contact-b', 'new-contact-b'],
  ])

  assert.equal(resolveId(map, 'contact-a', 'contact', 'lead-a'), 'new-contact-a')
  assert.equal(resolveId(map, 'contact-b', 'contact', 'lead-b'), 'new-contact-b')
})

test('resolveId rejects missing relationship references', () => {
  assert.throws(
    () => resolveId(new Map(), 'missing-org', 'organization', 'contact-a'),
    /Missing organization reference/
  )
})
