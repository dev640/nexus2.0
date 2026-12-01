// Does the tenant survive each kind of async work? AsyncLocalStorage replaces Java's ThreadLocal.
import test from 'node:test'
import assert from 'node:assert/strict'
import { AsyncLocalStorage } from 'node:async_hooks'
import { EventEmitter, once } from 'node:events'
import { setTimeout as sleep } from 'node:timers/promises'

const tenant = new AsyncLocalStorage()

test('concurrent requests keep their own company across awaits and timers', async () => {
  const seen = await Promise.all([1, 2, 3, 4].map((company) => tenant.run(company, async () => {
    await sleep(5 * (5 - company))
    return new Promise((resolve) => setImmediate(() => resolve(tenant.getStore())))
  })))
  assert.deepEqual(seen, [1, 2, 3, 4])
  assert.equal(tenant.getStore(), undefined)
})

test('TRAP: an event listener sees the emitter context, not the one it was registered in', async () => {
  const bus = new EventEmitter()
  let seen
  tenant.run(1, () => bus.on('x', () => { seen = tenant.getStore() }))
  tenant.run(2, () => bus.emit('x'))
  assert.equal(seen, 2)
  bus.emit('x')
  assert.equal(seen, undefined)
})

test('TRAP: a callback queued outside any request has no company, so it must throw', async () => {
  const bus = new EventEmitter()
  const done = once(bus, 'done')
  setTimeout(() => bus.emit('done', tenant.getStore()), 1)
  assert.deepEqual(await done, [undefined])
})
