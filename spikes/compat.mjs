// Run by java/CompatSpikeTest.java: reads what Java produced, answers with what Node produced.
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import pg from 'pg'
import { checkSchema, configurePgTypes, signToken, verifyToken } from './lib.mjs'

const [directory, databaseUrl, migrations] = process.argv.slice(2)
const java = JSON.parse(readFileSync(`${directory}/java.json`, 'utf8'))

for (const { secret, token } of java.tokens) {
  const header = jwt.decode(token, { complete: true }).header
  const claims = verifyToken(token, secret)
  assert.equal(claims.sub, 'ada@nexus.test')
  assert.equal(claims.type, 'access')
  assert.equal(claims.tokenVersion, 3)
  console.log(`SPIKE jwt java->node ok: ${Buffer.byteLength(secret)} byte secret is ${header.alg}`)
}

assert.ok(await bcrypt.compare(java.password, java.hash))
assert.ok(!(await bcrypt.compare('wrong', java.hash)))
console.log(`SPIKE bcrypt java->node ok: ${java.hash.slice(0, 7)}`)

configurePgTypes()
const client = new pg.Client({ connectionString: databaseUrl })
await client.connect()
console.log(`SPIKE schema guard ok: ${await checkSchema(client, migrations, '22')} checksums match`)
await assert.rejects(checkSchema(client, migrations, '21'), /expected 21/)
const { rows } = await client.query(
  'select 42::int8 as id, t::timestamp as at from unnest($1::text[]) with ordinality as x(t, n) order by n',
  [java.timestamps.input])
await assert.rejects(client.query('select 9007199254740993::int8'), /safe integer/)
await client.end()
assert.equal(rows[0].id, 42)
const mismatches = rows.map((row, i) => [row.at, java.timestamps.json[i]]).filter(([node, j]) => node !== j)
console.log(mismatches.length
  ? `SPIKE timestamps DIFFER [node, java]: ${JSON.stringify(mismatches)}`
  : `SPIKE timestamps ok: ${rows.length} values identical`)

writeFileSync(`${directory}/node.json`, JSON.stringify({
  tokens: java.tokens.map(({ secret }) => ({ secret, token: signToken('ada@nexus.test', 3, 'access', secret, 600) })),
  hash: await bcrypt.hash(java.password, 10),
}))
