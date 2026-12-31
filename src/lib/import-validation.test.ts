import { describe, expect, test } from 'vitest'
import { validateImportData } from './import-validation'

const validPayload = {
  organizations: [{ id: 'org-1', name: 'Acme', industry: null, size: null, website: null }],
  contacts: [{ id: 'contact-1', name: 'Alex', email: 'alex@example.com', phone: null, role: null, organizationId: 'org-1' }],
  leads: [{ id: 'lead-1', title: 'Renewal', status: 'New', source: null, priority: 'Medium', nextAction: null, notes: null, organizationId: 'org-1', contactId: 'contact-1' }],
  activities: [{ id: 'activity-1', channel: 'Email', description: 'Sent intro', outcome: null, timestamp: '2026-01-01T10:00:00.000Z', leadId: 'lead-1', contactId: 'contact-1', organizationId: 'org-1' }],
  tasks: [{ id: 'task-1', title: 'Follow up', dueDate: '2026-01-02', priority: 'Medium', completed: false, leadId: 'lead-1', contactId: 'contact-1', organizationId: 'org-1' }],
}

describe('import payload validation', () => {
  test('accepts a valid export payload', () => {
    expect(validateImportData(validPayload).success).toBe(true)
  })

  test('rejects missing entity collections', () => {
    const result = validateImportData({ organizations: [] })
    expect(result.success).toBe(false)
    if (!result.success) expect(result.errors).toContain('contacts must be an array')
  })

  test('rejects invalid field types and timestamps', () => {
    const result = validateImportData({
      ...validPayload,
      tasks: [{ ...validPayload.tasks[0], completed: 'false' }],
      activities: [{ ...validPayload.activities[0], timestamp: 'not-a-date' }],
    })
    expect(result.success).toBe(false)
  })

  test('rejects oversized entity collections', () => {
    const result = validateImportData({
      ...validPayload,
      organizations: Array.from({ length: 10001 }, (_, index) => ({
        ...validPayload.organizations[0], id: `org-${index}`,
      })),
    })
    expect(result.success).toBe(false)
  })
})
