/** One line of the audit log, written by the auditTrail function. */
export interface AuditEntry {
  id: string
  at: string
  by: string
  collection: string
  docId: string
  change: 'create' | 'update' | 'delete' | 'restore'
  title: string
  /** Only the fields that changed. */
  before: Record<string, unknown> | null
  after: Record<string, unknown> | null
}
