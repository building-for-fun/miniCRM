export type IdMap = Map<string, string>

export function createIdMap(records: Array<{ id: string }>, entity: string): IdMap {
  const ids: IdMap = new Map()

  for (const record of records) {
    if (!record.id || typeof record.id !== 'string') {
      throw new Error(`Invalid ${entity} id`)
    }
    if (ids.has(record.id)) {
      throw new Error(`Duplicate ${entity} id in import: ${record.id}`)
    }
    ids.set(record.id, crypto.randomUUID())
  }

  return ids
}

export function resolveId(map: IdMap, sourceId: string, relation: string, recordId: string): string {
  const resolvedId = map.get(sourceId)
  if (!resolvedId) {
    throw new Error(`Missing ${relation} reference "${sourceId}" on record "${recordId}"`)
  }
  return resolvedId
}
