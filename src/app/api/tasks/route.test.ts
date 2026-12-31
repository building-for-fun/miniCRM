import { beforeEach, describe, expect, test, vi } from 'vitest'
import { NextRequest } from 'next/server'

const { prismaMock } = vi.hoisted(() => ({
  prismaMock: { $transaction: vi.fn() }
}))

vi.mock('@/lib/prisma', () => ({ default: prismaMock }))

import { PATCH } from './route'

function request(body: unknown) {
  return new NextRequest('http://localhost/api/tasks', {
    method: 'PATCH',
    body: JSON.stringify(body),
    headers: { 'content-type': 'application/json' }
  })
}

describe('PATCH /api/tasks', () => {
  const tx = {
    task: { findUnique: vi.fn(), update: vi.fn() },
    activity: { create: vi.fn() }
  }

  beforeEach(() => {
    vi.clearAllMocks()
    prismaMock.$transaction.mockImplementation(async (callback) => callback(tx))
  })

  test('updates an incomplete task and creates one linked completion activity in the transaction', async () => {
    tx.task.findUnique
      .mockResolvedValueOnce({
        id: 'task-1', title: 'Call customer', completed: false,
        leadId: 'lead-1', contactId: 'contact-1', organizationId: 'org-1'
      })
    tx.task.update.mockResolvedValue({
      id: 'task-1', title: 'Call customer', completed: true,
      leadId: 'lead-1', contactId: 'contact-1', organizationId: 'org-1'
    })
    tx.activity.create.mockResolvedValue({ id: 'activity-1' })

    const response = await PATCH(request({ id: 'task-1', completed: true }))
    expect(response.status).toBe(200)
    expect(tx.task.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'task-1' }, data: { completed: true }
    }))
    expect(tx.activity.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        channel: 'Task', leadId: 'lead-1', contactId: 'contact-1', organizationId: 'org-1'
      })
    })
  })

  test('does not create duplicate activity when completion is repeated', async () => {
    tx.task.findUnique
      .mockResolvedValueOnce({ id: 'task-1', title: 'Call customer', completed: true })
      .mockResolvedValueOnce({ id: 'task-1', title: 'Call customer', completed: true })

    const response = await PATCH(request({ id: 'task-1', completed: true }))
    expect(response.status).toBe(200)
    expect(tx.task.update).not.toHaveBeenCalled()
    expect(tx.activity.create).not.toHaveBeenCalled()
  })

  test('returns an error when activity creation fails so the transaction can roll back', async () => {
    tx.task.findUnique.mockResolvedValue({
      id: 'task-1', title: 'Call customer', completed: false
    })
    tx.task.update.mockResolvedValue({
      id: 'task-1', title: 'Call customer', completed: true,
      leadId: 'lead-1', contactId: 'contact-1', organizationId: 'org-1'
    })
    tx.activity.create.mockRejectedValue(new Error('activity insert failed'))

    const response = await PATCH(request({ id: 'task-1', completed: true }))
    expect(response.status).toBe(500)
    expect(prismaMock.$transaction).toHaveBeenCalledOnce()
  })
})
