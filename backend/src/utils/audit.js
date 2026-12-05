const { uid } = require('./ids')
const { today, nowIso } = require('./dates')

function recordAudit(db, { actor, action, entityType, entityId = null, departmentId = null, summary, details = null, ipAddress = null }) {
  const stmt = db.prepare(`
    INSERT INTO audit_logs (
      id, actor_id, actor_name, actor_role, department_id,
      action, entity_type, entity_id, summary, details, ip_address, date, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)

  stmt.run(
    uid('ac'),
    actor?.id || null,
    actor?.name || 'System',
    actor?.role || 'system',
    departmentId || null,
    action,
    entityType,
    entityId,
    summary,
    details ? JSON.stringify(details) : null,
    ipAddress,
    today(),
    nowIso(),
  )
}

module.exports = { recordAudit }
