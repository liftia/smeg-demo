import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Dish, Table } from '../src/types.ts'
import { emptyApp, call } from '../test-utils/app.ts'
import { add, advance, open, order, send } from '../test-utils/actions.ts'

async function tables(app: ReturnType<typeof emptyApp>): Promise<Table[]> {
  const { status, body } = await call<Table[]>(app, 'GET', '/api/tables')
  assert.equal(status, 200)
  return body
}

test('tables: ready only for the table whose ticket is ready', async () => {
  const app = emptyApp()
  await open(app, 1)
  await add(app, 1, 5)
  await send(app, 1)
  await open(app, 2)
  await add(app, 2, 7)
  await send(app, 2)
  assert.deepEqual((await tables(app)).map((table) => table.ready), [false, false, false, false, false, false, false, false])
  await advance(app, 1)
  await advance(app, 1)
  assert.deepEqual((await tables(app)).filter((table) => table.ready).map((table) => table.number), [1])
  await advance(app, 1)
  assert.ok((await tables(app)).every((table) => table.ready === false))
})

test('menu: remaining only on dishes with a counter, 0 once sold out', async () => {
  const app = emptyApp()
  await open(app, 1)
  await add(app, 1, 8, 2)
  await send(app, 1)
  const before = (await call<Dish[]>(app, 'GET', '/api/menu')).body
  assert.equal(before.find((dish) => dish.id === 8)?.remaining, 3)
  assert.equal(before.find((dish) => dish.id === 10)?.remaining, 6)
  assert.deepEqual(before.filter((dish) => 'remaining' in dish).map((dish) => dish.id), [8, 10])
  await call(app, 'POST', '/api/kitchen/board/10/sell-out')
  const after = (await call<Dish[]>(app, 'GET', '/api/menu')).body
  assert.equal(after.find((dish) => dish.id === 10)?.remaining, 0)
})

test('order: a warning for each dish that contains an allergy of the table, or has traces of it', async () => {
  const app = emptyApp()
  await open(app, 1)
  assert.deepEqual((await order(app, 1)).dishWarnings, [])
  await call(app, 'PUT', '/api/orders/1/allergies', { allergies: ['arachide'] })
  assert.deepEqual((await order(app, 1)).dishWarnings, [
    { dishId: 6, text: 'Contient arachide' },
    { dishId: 11, text: 'Traces arachide' },
  ])
})

test('order lines: ticket status and cancellable follow the kitchen', async () => {
  const app = emptyApp()
  await open(app, 1)
  await add(app, 1, 5)
  await add(app, 1, 14)
  await send(app, 1)
  await add(app, 1, 7)
  const progress = async () =>
    (await order(app, 1)).lines.map((line) => [line.id, line.ticketStatus, line.cancellable])
  assert.deepEqual(await progress(), [
    [1, 'todo', true],
    [2, null, true],
    [3, null, true],
  ])
  await advance(app, 1)
  assert.deepEqual(await progress(), [
    [1, 'in-progress', false],
    [2, null, true],
    [3, null, true],
  ])
  await call(app, 'DELETE', '/api/orders/1/lines/2')
  assert.deepEqual((await progress())[1], [2, null, false])
})

test('tables: a paid table is never ready, even with a ready ticket', async () => {
  const app = emptyApp()
  await open(app, 1)
  await add(app, 1, 5)
  await send(app, 1)
  await advance(app, 1)
  await advance(app, 1)
  assert.equal((await call(app, 'POST', '/api/orders/1/pay')).status, 200)
  assert.ok((await tables(app)).every((table) => table.ready === false))
})

test('order lines: a served ticket is not cancellable; a drink of a started dispatch stays cancellable', async () => {
  const app = emptyApp()
  await open(app, 1)
  await add(app, 1, 5)
  await add(app, 1, 14)
  await send(app, 1)
  await advance(app, 1)
  const drink = (await order(app, 1)).lines[1]
  assert.deepEqual([drink?.ticketStatus, drink?.cancellable], [null, true])
  await advance(app, 1)
  await advance(app, 1)
  const dish = (await order(app, 1)).lines[0]
  assert.deepEqual([dish?.ticketStatus, dish?.cancellable], ['served', false])
})
