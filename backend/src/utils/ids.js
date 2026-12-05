const crypto = require('crypto')

function uid(prefix = 'id') {
  return `${prefix}-${crypto.randomBytes(6).toString('hex')}`
}

module.exports = { uid }
