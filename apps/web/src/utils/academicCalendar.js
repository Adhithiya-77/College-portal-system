const DAY = 86400000
const iso = time => new Date(time).toISOString().slice(0, 10)
const validDate = date => /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date)) && iso(Date.parse(date)) === date
const shift = (date, days) => validDate(date) ? iso(Date.parse(date) + days * DAY) : undefined
const earliest = (...dates) => dates.filter(Boolean).sort()[0]
const latest = (...dates) => dates.filter(Boolean).sort().at(-1)

// Date inputs use ISO calendar dates. UTC arithmetic avoids local daylight-saving changes.
export function dateBounds({ startDate, endDate, firstStart, firstEnd, secondStart, secondEnd }) {
  const lastFirst = earliest(shift(secondStart, -1), shift(endDate, -1))
  const firstSecond = latest(shift(firstEnd, 1), shift(startDate, 1))
  return {
    startDate: { max: earliest(firstStart, shift(endDate, -1)) },
    endDate: { min: latest(secondEnd, shift(startDate, 1)) },
    firstStart: { min: startDate, max: earliest(firstEnd, lastFirst) },
    firstEnd: { min: latest(startDate, firstStart), max: lastFirst },
    secondStart: { min: firstSecond, max: earliest(endDate, secondEnd) },
    secondEnd: { min: latest(secondStart, firstSecond), max: endDate },
  }
}

export function splitTerms({ startDate, endDate }) {
  if (!validDate(startDate) || !validDate(endDate)) return null
  const start = Date.parse(startDate)
  const end = Date.parse(endDate)
  if (!(start < end)) return null
  const middle = start + Math.floor((end - start) / (2 * DAY)) * DAY
  return { firstStart: startDate, firstEnd: iso(middle), secondStart: iso(middle + DAY), secondEnd: endDate }
}

export function calendarErrors(values) {
  const { startDate, endDate, firstStart, firstEnd, secondStart, secondEnd } = values
  const errors = {}
  for (const key of ['startDate', 'endDate', 'firstStart', 'firstEnd', 'secondStart', 'secondEnd']) {
    if (values[key] && !validDate(values[key])) errors[key] = 'Enter a valid calendar date with a four-digit year.'
  }
  if (Object.keys(errors).length) return errors
  if (startDate && endDate && endDate <= startDate) {
    errors.endDate = endDate === startDate ? 'Allow at least two days for two separate terms.'
      : 'Academic year end date cannot be before its start date.'
    return errors
  }
  const labels = {
    firstStart: 'First term start', firstEnd: 'First term end',
    secondStart: 'Second term start', secondEnd: 'Second term end',
  }
  for (const [key, label] of Object.entries(labels)) {
    const date = values[key]
    if (!date) continue
    if (startDate && date < startDate) errors[key] = label + ' date cannot be before the academic year start date.'
    if (endDate && date > endDate) errors[key] = label + ' date cannot exceed the academic year end date.'
  }
  if (firstStart && firstEnd && firstEnd < firstStart) errors.firstEnd ??= 'First term end date cannot be before its start date.'
  if (secondStart && firstEnd && secondStart <= firstEnd) errors.secondStart ??= 'Second term must start after the first term ends.'
  if (secondStart && secondEnd && secondEnd < secondStart) errors.secondEnd ??= 'Second term end date cannot be before its start date.'
  return errors
}
