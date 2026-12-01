// The frontend opens ws://host/ws/chat?token=... : prove the same handshake on plain `ws`.
import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
import WebSocket, { WebSocketServer } from 'ws'
import { signToken, verifyToken } from './lib.mjs'

const secret = 'spike-only-secret-that-is-at-least-32-bytes'

test('handshake accepts an access token and rejects everything else', async (t) => {
  const sockets = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 })
  const server = createServer().on('upgrade', (request, socket, head) => {
    const url = new URL(request.url, 'http://localhost')
    try {
      const claims = verifyToken(url.searchParams.get('token'), secret)
      if (url.pathname !== '/ws/chat' || claims.type !== 'access') throw new Error('refused')
      sockets.handleUpgrade(request, socket, head, (ws) => ws.send(claims.sub))
    } catch {
      socket.end('HTTP/1.1 401 Unauthorized\r\n\r\n')
    }
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => { for (const ws of sockets.clients) ws.terminate(); server.close() })
  const base = `ws://127.0.0.1:${server.address().port}/ws/chat`

  const good = new WebSocket(`${base}?token=${signToken('ada@nexus.test', 0, 'access', secret, 60)}`)
  const [message] = await once(good, 'message')
  assert.equal(String(message), 'ada@nexus.test')
  good.close()

  for (const token of ['', 'garbage', signToken('ada@nexus.test', 0, 'refresh', secret, 60),
    signToken('ada@nexus.test', 0, 'access', secret, -1)]) {
    const [error] = await once(new WebSocket(`${base}?token=${token}`), 'error')
    assert.match(error.message, /401/)
  }
})
