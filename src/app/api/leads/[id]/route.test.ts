import { beforeEach, describe, expect, test, vi } from 'vitest'
import { NextRequest } from 'next/server'

const { prismaMock } = vi.hoisted(() => ({
  prismaMock: { $transaction: vi.fn() }
}))

vi.mock('@/lib/prisma', () => ({ default: prismaMock }))

import { PATCH } from './route'

function request(body: unknown) {
  return new NextRequest('http://localhost/api/leads/lead-1', {
    method: 'PATCH',
    body: JSON.stringify(body),
    headers: { 'content-type': 'application/json' }
  })
}

describe('PATCH /api/leads/[id]', () => {
  const tx = {
    lead: { findUnique: vi.fn(), update: vi.fn() },
    activity: { create: vi.fn() }
  }

  beforeEach(() => {
    vi.clearAllMocks()
    prismaMock.$transaction.mockImplementation(async (callback) => callback(tx))
  })

  test('updates status and creates a linked activity within one transaction', async () => {
    tx.lead.findUnique.mockResolvedValue({
      id: 'lead-1', status: 'New', contactId: 'contact-1', organizationId: 'org-1'
    })
    tx.lead.update.mockResolvedValue({
      id: 'lead-1', status: 'Qualified', contactId: 'contact-1', organizationId: 'org-1'
    })

    const response = await PATCH(request({ status: 'Qualified' }), {
      params: Promise.resolve({ id: 'lead-1' })
    })

    expect(response.status).toBe(200)
    expect(tx.activity.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        channel: 'Status',
        description: 'Stage updated from "New" to "Qualified"',
        leadId: 'lead-1', contactId: 'contact-1', organizationId: 'org-1'
      })
    })
  })

  test('does not create duplicate activity when status is unchanged', async () => {
    tx.lead.findUnique.mockResolvedValue({
      id: 'lead-1', status: 'Qualified', contactId: 'contact-1', organizationId: 'org-1'
    })
    tx.lead.update.mockResolvedValue({
      id: 'lead-1', status: 'Qualified', contactId: 'contact-1', organizationId: 'org-1'
    })

    const response = await PATCH(request({ status: 'Qualified' }), {
      params: Promise.resolve({ id: 'lead-1' })
    })

    expect(response.status).toBe(200)
    expect(tx.activity.create).not.toHaveBeenCalled()
  })

  test('returns an error when activity creation fails so the transaction can roll back', async () => {
    tx.lead.findUnique.mockResolvedValue({
      id: 'lead-1', status: 'New', contactId: 'contact-1', organizationId: 'org-1'
    })
    tx.lead.update.mockResolvedValue({
      id: 'lead-1', status: 'Qualified', contactId: 'contact-1', organizationId: 'org-1'
    })
    tx.activity.create.mockRejectedValue(new Error('activity insert failed'))

    const response = await PATCH(request({ status: 'Qualified' }), {
      params: Promise.resolve({ id: 'lead-1' })
    })

    expect(response.status).toBe(500)
    expect(prismaMock.$transaction).toHaveBeenCalledOnce()
  })
})
