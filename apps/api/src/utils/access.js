function matchesTarget(target, user) {
  if (!target || !user) return false
  if (target.userId) return target.userId === user.id

  const userDept = user.departmentId || ''
  const targetDept = target.departmentId || ''
  const inDept = !targetDept || targetDept === userDept

  switch (target.type) {
    case 'college':
      return true
    case 'department':
      return Boolean(targetDept) && targetDept === userDept
    case 'year':
      return user.role === 'student' && inDept && user.year === target.year
    case 'section':
      return user.role === 'student' && inDept && user.year === target.year && user.section === target.section
    case 'role':
      return user.role === target.role && inDept
    default:
      return false
  }
}

module.exports = { matchesTarget }
