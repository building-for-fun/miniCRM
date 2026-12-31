export interface ImportOrganization {
  id: string
  name: string
  industry: string | null
  size: string | null
  website: string | null
}

export interface ImportContact {
  id: string
  name: string
  email: string
  phone: string | null
  role: string | null
  organizationId: string
}

export interface ImportLead {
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

export interface ImportActivity {
  id: string
  channel: string
  description: string
  outcome: string | null
  timestamp: string
  leadId: string
  contactId: string
  organizationId: string
}

export interface ImportTask {
  id: string
  title: string
  dueDate: string
  priority: string
  completed: boolean
  leadId: string
  contactId: string
  organizationId: string
}

export interface ImportData {
  organizations: ImportOrganization[]
  contacts: ImportContact[]
  leads: ImportLead[]
  activities: ImportActivity[]
  tasks: ImportTask[]
}

type ValidationResult =
  | { success: true; data: ImportData }
  | { success: false; errors: string[] }

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isString = (value: unknown): value is string => typeof value === 'string'
const isNullableString = (value: unknown): value is string | null =>
  value === null || isString(value)

function validateRecords<T>(
  value: unknown,
  key: keyof ImportData,
  fields: Record<string, (field: unknown) => boolean>,
  errors: string[],
): value is T[] {
  if (!Array.isArray(value)) {
    errors.push(`${String(key)} must be an array`)
    return false
  }
  if (value.length > 10000) {
    errors.push(`${String(key)} exceeds the 10,000 record limit`)
    return false
  }

  value.forEach((record, index) => {
    if (!isRecord(record)) {
      errors.push(`${String(key)}[${index}] must be an object`)
      return
    }
    for (const [field, predicate] of Object.entries(fields)) {
      if (!predicate(record[field])) {
        errors.push(`${String(key)}[${index}].${field} is invalid`)
      }
    }
  })
  return true
}

const required = (value: unknown): boolean => isString(value) && value.trim().length > 0

export function validateImportData(value: unknown): ValidationResult {
  if (!isRecord(value)) return { success: false, errors: ['Payload must be an object'] }

  const errors: string[] = []
  const organizationFields = {
    id: required, name: required, industry: isNullableString,
    size: isNullableString, website: isNullableString,
  }
  const contactFields = {
    id: required, name: required, email: required, phone: isNullableString,
    role: isNullableString, organizationId: required,
  }
  const leadFields = {
    id: required, title: required, status: required, source: isNullableString,
    priority: required, nextAction: isNullableString, notes: isNullableString,
    organizationId: required, contactId: required,
  }
  const activityFields = {
    id: required, channel: required, description: required, outcome: isNullableString,
    timestamp: (field: unknown) => isString(field) && !Number.isNaN(Date.parse(field)),
    leadId: required, contactId: required, organizationId: required,
  }
  const taskFields = {
    id: required, title: required, dueDate: required, priority: required,
    completed: (field: unknown) => typeof field === 'boolean',
    leadId: required, contactId: required, organizationId: required,
  }

  const organizationsValid = validateRecords<ImportOrganization>(value.organizations, 'organizations', organizationFields, errors)
  const contactsValid = validateRecords<ImportContact>(value.contacts, 'contacts', contactFields, errors)
  const leadsValid = validateRecords<ImportLead>(value.leads, 'leads', leadFields, errors)
  const activitiesValid = validateRecords<ImportActivity>(value.activities, 'activities', activityFields, errors)
  const tasksValid = validateRecords<ImportTask>(value.tasks, 'tasks', taskFields, errors)

  if (errors.length || !organizationsValid || !contactsValid || !leadsValid || !activitiesValid || !tasksValid) {
    return { success: false, errors }
  }

  return {
    success: true,
    data: {
      organizations: value.organizations as ImportOrganization[],
      contacts: value.contacts as ImportContact[],
      leads: value.leads as ImportLead[],
      activities: value.activities as ImportActivity[],
      tasks: value.tasks as ImportTask[],
    },
  }
}
