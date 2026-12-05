// localStorage stand-in for the database.
import { seedData } from '../data/mockData'

const KEY = 'cc_db_v1'
let memory = null // used if storage is unavailable
const clone = (v) => JSON.parse(JSON.stringify(v))

export function readDb() {
  try {
    const saved = localStorage.getItem(KEY)
    if (saved) return JSON.parse(saved)
  } catch { /* fall through to memory/seed */ }
  return clone(memory || seedData)
}

export function writeDb(db) {
  memory = db
  try { localStorage.setItem(KEY, JSON.stringify(db)) } catch { /* keep in memory */ }
}

export function resetDb() {
  memory = null
  try { localStorage.removeItem(KEY) } catch { /* ignore */ }
}
