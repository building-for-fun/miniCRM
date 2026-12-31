import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'

interface ImportOrganization {
  id: string
  name: string
  industry: string | null
  size: string | null
  website: string | null
}

interface ImportContact {
  id: string
  name: string
  email: string
  phone: string | null
  role: string | null
  organizationId: string
}

interface ImportLead {
  id: string
  title: string
  status: string
  source: string | null
  priority: string
  nextAction: string | null
  notes: string | null
  organizationId: string
  contactId: string
}

interface ImportActivity {
  id: string
  channel: string
  description: string
  outcome: string | null
  timestamp: string
  leadId: string
  contactId: string
  organizationId: string
}

interface ImportTask {
  id: string
  title: string
  dueDate: string
  priority: string
  completed: boolean
  leadId: string
  contactId: string
  organizationId: string
}

interface ImportData {
  organizations: ImportOrganization[]
  contacts: ImportContact[]
  leads: ImportLead[]
  activities: ImportActivity[]
  tasks: ImportTask[]
}

type IdMap = Map<string, string>

function createIdMap(records: Array<{ id: string }>, entity: string): IdMap {
  const ids = new Map<string, string>()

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

function resolveId(map: IdMap, sourceId: string, relation: string, recordId: string): string {
  const resolvedId = map.get(sourceId)
  if (!resolvedId) {
    throw new Error(`Missing ${relation} reference "${sourceId}" on record "${recordId}"`)
  }
  return resolvedId
}

function isImportData(value: unknown): value is ImportData {
  if (!value || typeof value !== 'object') return false

  const data = value as Record<string, unknown>
  return ['organizations', 'contacts', 'leads', 'activities', 'tasks']
    .every((key) => Array.isArray(data[key]))
}

export async function POST(request: NextRequest) {
  try {
    const payload: unknown = await request.json()
    if (!isImportData(payload)) {
      return NextResponse.json(
        { error: 'Invalid import payload: expected organizations, contacts, leads, activities, and tasks arrays' },
        { status: 400 }
      )
    }

    const body = payload
    // Allocate every destination ID before writing any records. All relationships
    // are then resolved by source ID, never by mutable/non-unique display names.
    const organizationIdMap = createIdMap(body.organizations, 'organization')
    const contactIdMap = createIdMap(body.contacts, 'contact')
    const leadIdMap = createIdMap(body.leads, 'lead')
    const activityIdMap = createIdMap(body.activities, 'activity')
    const taskIdMap = createIdMap(body.tasks, 'task')

    // Validate the complete relationship graph before the first database write.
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
      if (Number.isNaN(new Date(activity.timestamp).getTime())) {
        throw new Error(`Invalid activity timestamp on record "${activity.id}"`)
      }
    }

    for (const task of body.tasks) {
      resolveId(leadIdMap, task.leadId, 'lead', task.id)
      resolveId(contactIdMap, task.contactId, 'contact', task.id)
      resolveId(organizationIdMap, task.organizationId, 'organization', task.id)
    }

    // Keep the dependency order explicit: organizations → contacts → leads →
    // activities/tasks. Atomic rollback is handled in the follow-up import issue.
    for (const organization of body.organizations) {
      await prisma.organization.create({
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
      await prisma.contact.create({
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
      await prisma.lead.create({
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
      await prisma.activity.create({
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
      await prisma.task.create({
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
