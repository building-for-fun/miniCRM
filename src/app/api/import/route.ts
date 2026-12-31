import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { createIdMap, resolveId } from '@/lib/import-mapping'
import { validateImportData } from '@/lib/import-validation'

const MAX_IMPORT_BYTES = 5 * 1024 * 1024

export async function POST(request: NextRequest) {
  try {
    const contentLength = Number(request.headers.get('content-length') ?? 0)
    if (contentLength > MAX_IMPORT_BYTES) {
      return NextResponse.json({ error: 'Import payload exceeds the 5 MB limit' }, { status: 413 })
    }

    const rawBody = await request.text()
    if (new TextEncoder().encode(rawBody).byteLength > MAX_IMPORT_BYTES) {
      return NextResponse.json({ error: 'Import payload exceeds the 5 MB limit' }, { status: 413 })
    }

    let payload: unknown
    try {
      payload = JSON.parse(rawBody)
    } catch {
      return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 })
    }

    const validation = validateImportData(payload)
    if (!validation.success) {
      return NextResponse.json(
        { error: 'Invalid import payload', details: validation.errors },
        { status: 400 }
      )
    }

    const body = validation.data
    // Allocate destination IDs and validate the entire relationship graph before
    // opening the transaction, so malformed references never reach the database.
    const organizationIdMap = createIdMap(body.organizations, 'organization')
    const contactIdMap = createIdMap(body.contacts, 'contact')
    const leadIdMap = createIdMap(body.leads, 'lead')
    const activityIdMap = createIdMap(body.activities, 'activity')
    const taskIdMap = createIdMap(body.tasks, 'task')

    for (const contact of body.contacts) {
      resolveId(organizationIdMap, contact.organizationId, 'organization', contact.id)
    }
    for (const lead of body.leads) {
      resolveId(organizationIdMap, lead.organizationId, 'organization', lead.id)
      resolveId(contactIdMap, lead.contactId, 'contact', lead.id)
    }
    for (const activity of body.activities) {
      resolveId(leadIdMap, activity.leadId, 'lead', activity.id)
      resolveId(contactIdMap, activity.contactId, 'contact', activity.id)
      resolveId(organizationIdMap, activity.organizationId, 'organization', activity.id)
    }
    for (const task of body.tasks) {
      resolveId(leadIdMap, task.leadId, 'lead', task.id)
      resolveId(contactIdMap, task.contactId, 'contact', task.id)
      resolveId(organizationIdMap, task.organizationId, 'organization', task.id)
    }

    await prisma.$transaction(async (tx) => {
      for (const organization of body.organizations) {
        await tx.organization.create({
          data: {
            id: organizationIdMap.get(organization.id)!,
            name: organization.name,
            industry: organization.industry,
            size: organization.size,
            website: organization.website,
          },
        })
      }

      for (const contact of body.contacts) {
        await tx.contact.create({
          data: {
            id: contactIdMap.get(contact.id)!,
            name: contact.name,
            email: contact.email,
            phone: contact.phone,
            role: contact.role,
            organizationId: resolveId(organizationIdMap, contact.organizationId, 'organization', contact.id),
          },
        })
      }

      for (const lead of body.leads) {
        await tx.lead.create({
          data: {
            id: leadIdMap.get(lead.id)!,
            title: lead.title,
            status: lead.status,
            source: lead.source,
            priority: lead.priority,
            nextAction: lead.nextAction,
            notes: lead.notes,
            organizationId: resolveId(organizationIdMap, lead.organizationId, 'organization', lead.id),
            contactId: resolveId(contactIdMap, lead.contactId, 'contact', lead.id),
          },
        })
      }

      for (const activity of body.activities) {
        await tx.activity.create({
          data: {
            id: activityIdMap.get(activity.id)!,
            channel: activity.channel,
            description: activity.description,
            outcome: activity.outcome,
            timestamp: new Date(activity.timestamp),
            leadId: resolveId(leadIdMap, activity.leadId, 'lead', activity.id),
            contactId: resolveId(contactIdMap, activity.contactId, 'contact', activity.id),
            organizationId: resolveId(organizationIdMap, activity.organizationId, 'organization', activity.id),
          },
        })
      }

      for (const task of body.tasks) {
        await tx.task.create({
          data: {
            id: taskIdMap.get(task.id)!,
            title: task.title,
            dueDate: task.dueDate,
            priority: task.priority,
            completed: task.completed,
            leadId: resolveId(leadIdMap, task.leadId, 'lead', task.id),
            contactId: resolveId(contactIdMap, task.contactId, 'contact', task.id),
            organizationId: resolveId(organizationIdMap, task.organizationId, 'organization', task.id),
          },
        })
      }
    })

    return NextResponse.json({
      ok: true,
      imported: {
        organizations: body.organizations.length,
        contacts: body.contacts.length,
        leads: body.leads.length,
        activities: body.activities.length,
        tasks: body.tasks.length,
      },
    })
  } catch (error) {
    console.error('Import failed:', error)
    const message = error instanceof Error ? error.message : 'Failed to import data'
    const isValidationError = message.startsWith('Invalid ') ||
      message.startsWith('Duplicate ') ||
      message.startsWith('Missing ')
    return NextResponse.json(
      { error: isValidationError ? message : 'Failed to import data' },
      { status: isValidationError ? 400 : 500 }
    )
  }
}
