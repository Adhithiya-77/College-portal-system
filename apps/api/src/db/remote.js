const Database = require('libsql')

function cleanRow(row) {
  if (row) delete row._metadata
  return row
}

function openRemoteDatabase(url, authToken) {
  const db = new Database(url, { authToken })
  const prepare = db.prepare.bind(db)
  db.prepare = sql => {
    const stmt = prepare(sql)
    // Preserve a single NULL as a positional argument and omit driver metadata.
    const bind = params => params.length === 1 && params[0] === null ? [[null]] : params
    const { get, all, run } = stmt
    stmt.get = (...params) => cleanRow(get.apply(stmt, bind(params)))
    stmt.all = (...params) => all.apply(stmt, bind(params)).map(cleanRow)
    stmt.run = (...params) => run.apply(stmt, bind(params))
    return stmt
  }
  return db
}

module.exports = { openRemoteDatabase }
