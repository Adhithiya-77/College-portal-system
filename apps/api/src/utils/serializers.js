function serializeDepartment(row) {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    description: row.description || '',
    hodId: row.hod_id || '',
    status: row.status || 'active',
    createdAt: row.created_at,
  }
}

function serializeStudent(row) {
  return {
    id: row.id,
    name: row.name,
    registerNo: row.register_no || row.login_id,
    academicStatus: row.academic_status || null,
    semester: row.semester || null,
    departmentId: row.department_id || '',
    year: row.year,
    section: row.section,
    classId: row.class_id || '',
    email: row.email,
    phone: row.phone,
    active: Boolean(row.active),
    accountStatus: row.account_status || (row.active ? 'active' : 'inactive'),
    accountActivatedAt: row.account_activated_at || '',
    mustChangePassword: Boolean(row.must_change_password),
    passwordChangedAt: row.password_changed_at || '',
    createdAt: row.created_at,
  }
}

function serializeTeacher(row) {
  return {
    id: row.id,
    employeeId: row.employee_id || row.login_id,
    name: row.name,
    departmentId: row.department_id || '',
    designation: row.designation || '',
    email: row.email,
    phone: row.phone,
    active: Boolean(row.active),
    accountStatus: row.account_status || (row.active ? 'active' : 'inactive'),
    accountActivatedAt: row.account_activated_at || '',
    mustChangePassword: Boolean(row.must_change_password),
    passwordChangedAt: row.password_changed_at || '',
    createdAt: row.created_at,
  }
}

function serializeHod(row) {
  return {
    id: row.id,
    employeeId: row.login_id,
    name: row.name,
    departmentId: row.department_id || '',
    designation: row.designation || '',
    email: row.email,
    phone: row.phone,
    active: Boolean(row.active),
    accountStatus: row.account_status || (row.active ? 'active' : 'inactive'),
    accountActivatedAt: row.account_activated_at || '',
    mustChangePassword: Boolean(row.must_change_password),
    passwordChangedAt: row.password_changed_at || '',
    createdAt: row.created_at,
  }
}

function serializeAdmin(row) {
  return {
    id: row.id,
    adminId: row.login_id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    designation: row.designation || '',
    departmentId: '',
    active: Boolean(row.active),
    accountStatus: row.account_status || (row.active ? 'active' : 'inactive'),
    mustChangePassword: Boolean(row.must_change_password),
    passwordChangedAt: row.password_changed_at || '',
  }
}

function serializeUserAuth(userRow, studentRow = null) {
  const base = {
    id: userRow.id,
    role: userRow.role,
    loginId: userRow.login_id,
    name: userRow.name,
    email: userRow.email,
    phone: userRow.phone,
    departmentId: userRow.department_id || '',
    active: Boolean(userRow.active),
    accountStatus: userRow.account_status || (userRow.active ? 'active' : 'inactive'),
    accountActivatedAt: userRow.account_activated_at || '',
    mustChangePassword: Boolean(userRow.must_change_password),
    passwordChangedAt: userRow.password_changed_at || '',
    createdAt: userRow.created_at,
  }

  if (userRow.role === 'student') {
    return {
      ...base,
      registerNo: studentRow?.register_no || userRow.login_id,
      year: studentRow?.year || '',
      section: studentRow?.section || '',
    }
  }
  if (userRow.role === 'teacher' || userRow.role === 'hod') {
    return {
      ...base,
      employeeId: userRow.login_id,
      designation: userRow.designation || '',
    }
  }
  return {
    ...base,
    adminId: userRow.login_id,
    designation: userRow.designation || '',
  }
}

function serializeAnnouncement(row) {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    authorId: row.author_id,
    authorName: row.author_name,
    creatorRole: row.creator_role || '',
    departmentId: row.department_id || '',
    target: {
      type: row.target_type,
      departmentId: row.target_department_id || '',
      year: row.target_year || '',
      section: row.target_section || '',
      role: row.target_role || '',
    },
    date: row.date,
    expiryDate: row.expiry_date || '',
    status: row.status || 'active',
    important: Boolean(row.important),
  }
}

function serializeClub(row) {
  return {
    id: row.id,
    name: row.name,
    departmentId: row.department_id || '',
    category: row.category || '',
    coordinator: row.coordinator,
    description: row.description,
    activityTitle: row.activity_title,
    activityDate: row.activity_date,
    status: row.status || 'active',
  }
}

function serializeClubMember(row) {
  return {
    id: row.id,
    clubId: row.club_id,
    userId: row.user_id,
    role: row.role,
    joinedAt: row.joined_at,
    ...(row.user_name ? { name: row.user_name } : {}),
    ...(row.login_id ? { loginId: row.login_id } : {}),
    ...(row.department_id !== undefined ? { departmentId: row.department_id || '' } : {}),
  }
}

function serializeEvent(row) {
  return {
    id: row.id,
    name: row.name,
    image: row.image,
    category: row.category || '',
    date: row.date,
    time: row.time,
    endTime: row.end_time || '',
    registrationDeadline: row.registration_deadline || '',
    venue: row.venue,
    organizer: row.organizer,
    departmentId: row.department_id || '',
    clubId: row.club_id || '',
    capacity: Number(row.capacity),
    description: row.description,
    status: row.status,
  }
}

function serializeRegistration(row) {
  return {
    id: row.id,
    eventId: row.event_id,
    studentId: row.student_id,
    date: row.date,
  }
}

function serializeNotification(row, readBy = []) {
  const target = {
    type: row.target_type,
    departmentId: row.target_department_id || '',
    year: row.target_year || '',
    section: row.target_section || '',
    role: row.target_role || '',
  }
  if (row.target_user_id) {
    target.userId = row.target_user_id
  }
  const result = {
    id: row.id,
    title: row.title,
    message: row.message,
    type: row.notification_type || 'general',
    relatedEntityType: row.related_entity_type || '',
    relatedEntityId: row.related_entity_id || '',
    target,
    date: row.date,
    readBy,
  }
  if (row.announcement_id) {
    result.announcementId = row.announcement_id
  }
  return result
}

function serializeActivity(row) {
  return {
    id: row.id,
    departmentId: row.department_id || '',
    text: row.summary,
    date: row.date,
  }
}

function serializeClass(row) {
  return {
    id: row.id,
    name: row.name,
    departmentId: row.department_id,
    year: row.year,
    section: row.section,
    advisorId: row.advisor_id || '',
    coAdvisorId: row.co_advisor_id || '',
    advisorName: row.advisor_name || '',
    advisorEmployeeId: row.advisor_employee_id || '',
    coAdvisorName: row.co_advisor_name || '',
    coAdvisorEmployeeId: row.co_advisor_employee_id || '',
    status: row.status || 'active',
    studentCount: row.student_count !== undefined ? Number(row.student_count) : undefined,
    createdAt: row.created_at,
  }
}

module.exports = {
  serializeDepartment,
  serializeClass,
  serializeStudent,
  serializeTeacher,
  serializeHod,
  serializeAdmin,
  serializeUserAuth,
  serializeAnnouncement,
  serializeClub,
  serializeClubMember,
  serializeEvent,
  serializeRegistration,
  serializeNotification,
  serializeActivity,
}
