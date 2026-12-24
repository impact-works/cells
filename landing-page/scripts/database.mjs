// Use the same disposable worker binding for local development and tests.
import { readFileSync, readdirSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'

export const db = new DatabaseSync(':memory:')
for (const file of readdirSync('drizzle').sort()) db.exec(readFileSync('drizzle/' + file, 'utf8'))

export const DB = {
  prepare(sql) {
    const statement = db.prepare(sql)
    return { bind: (...args) => () => statement.run(...args) }
  },
  async batch(statements) {
    return statements.map(run => run())
  }
}
