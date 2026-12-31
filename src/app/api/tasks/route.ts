import { NextRequest, NextResponse } from 'next/server'
import type { Prisma } from '@prisma/client'
import prisma from '@/lib/prisma'
import { mutationError } from '@/lib/http'

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const filter = searchParams.get('filter') || 'OPEN'

  const where: Prisma.TaskWhereInput = {}
  if (filter === 'OPEN') where.completed = false
  else if (filter === 'COMPLETED') where.completed = true

  const tasks = await prisma.task.findMany({
    where,
    include: {
      lead: true,
      contact: true,
      organization: true
    },
    orderBy: { createdAt: 'desc' }
  })
  return NextResponse.json(tasks)
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const lead = await prisma.lead.findUnique({ where: { id: body.leadId } })

    const task = await prisma.task.create({
      data: {
        title: body.title,
        dueDate: body.dueDate,
        priority: body.priority || 'Medium',
        completed: false,
        leadId: body.leadId,
        contactId: lead?.contactId || body.contactId,
        organizationId: lead?.organizationId || body.organizationId
      },
      include: { lead: true, contact: true, organization: true }
    })
    return NextResponse.json(task, { status: 201 })
  } catch (error) {
    return mutationError(error, 'Failed to create task')
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json()
    const { id, completed } = body

    if (typeof id !== 'string' || typeof completed !== 'boolean') {
      return NextResponse.json(
        { error: 'A task id and boolean completed value are required' },
        { status: 400 }
      )
    }

    const task = await prisma.$transaction(async (tx) => {
      const existingTask = await tx.task.findUnique({ where: { id } })
      if (!existingTask) return null

      const updatedTask = existingTask.completed === completed
        ? await tx.task.findUnique({
            where: { id },
            include: { lead: true, contact: true, organization: true }
          })
        : await tx.task.update({
            where: { id },
            data: { completed },
            include: { lead: true, contact: true, organization: true }
          })

      if (!existingTask.completed && completed && updatedTask) {
        await tx.activity.create({
          data: {
            channel: 'Task',
            description: `Completed task: "${updatedTask.title}"`,
            outcome: 'Action finished',
            leadId: updatedTask.leadId,
            contactId: updatedTask.contactId,
            organizationId: updatedTask.organizationId
          }
        })
      }

      return updatedTask
    })

    if (!task) return NextResponse.json({ error: 'Task not found' }, { status: 404 })
    return NextResponse.json(task)
  } catch (error) {
    return mutationError(error, 'Failed to update task')
  }
}
