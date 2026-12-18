import { test } from 'node:test'
import assert from 'node:assert/strict'
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

test('moving the records to a clean copy preserves the 90% rule and its examples', async t => {
  const root = mkdtempSync(join(tmpdir(), 'cells-move-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))

  // Each installation loads its own unchanged copy of the same runtime.
  async function install(name) {
    const dir = join(root, name)
    mkdirSync(dir)
    for (const file of ['package.json', 'model.js', 'space.js']) {
      copyFileSync(new URL(file, import.meta.url), join(dir, file))
    }
    const { openSpace } = await import(pathToFileURL(join(dir, 'space.js')).href)
    const records = join(dir, 'space')
    return { records, open: () => openSpace(records) }
  }

  const source = await install('source')
  const target = await install('target')
  const control = await install('control')
  const original = source.open()
  const { model } = original.read()
  model.command.name = 'Assign studio'
  model.rule.limit = 90
  model.examples.find(e => e.id === 'full').then = 'Rejected'
  model.examples.push(
    { id: 'atLimit', given: 75, when: 15, then: 'ShareSet' },
    { id: 'overLimit', given: 75, when: 16, then: 'Rejected' }
  )
  original.execute({ kind: 'ModelChanged', revision: 1, model }, 'Grid')
  original.execute({ kind: 'FieldAdded', revision: 2, field: 'accessNotes' }, 'Grid')
  const before = original.execute({
    kind: 'RoomEdited', revision: 3, room: '304', field: 'accessNotes', value: 'Door B'
  }, 'Grid')

  // Only the numbered event records travel. The destination has no seed data.
  mkdirSync(target.records)
  for (const file of readdirSync(source.records).filter(name => /^\d{12}\.json$/.test(name))) {
    copyFileSync(join(source.records, file), join(target.records, file))
  }
  const restored = target.open()
  assert.deepEqual(restored.read(), before)
  assert.deepEqual(before.history.map(e => e.kind), ['Opened', 'ModelChanged', 'FieldAdded', 'RoomEdited'])
  assert.ok(before.fields.includes('accessNotes'))
  assert.equal(before.rooms.find(r => r.id === '304').accessNotes, 'Door B')
  assert.equal(before.model.command.name, 'Assign studio')

  // A new percentage replaces the organisation’s previous share.
  function assign(db, percent) {
    return db.execute({
      kind: 'ShareSet', revision: db.read().revision, room: '304', organisation: 'Clay Club', percent
    }, 'Grid')
  }
  function total(state) {
    const room = state.rooms.find(r => r.id === '304')
    return Object.values(room.shares).reduce((sum, share) => sum + share, 0)
  }
  for (const db of [original, restored]) {
    const examples = db.preview()
    assert.equal(examples.length, 5)
    assert.ok(examples.every(example => example.pass))
    const accepted = assign(db, 15)
    assert.equal(total(accepted), 90)
    assert.throws(() => assign(db, 16), /91% allocated\. Limit: 90%/)
    assert.deepEqual(db.read(), accepted)
  }
  const stock = control.open()
  assert.equal(stock.read().model.rule.limit, 100)
  assert.equal(total(assign(stock, 16)), 91)
})
