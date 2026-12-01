// Spike code: throwaway proofs for the Java to Node port. Not production code.
import jwt from 'jsonwebtoken'
import pg from 'pg'
import { crc32 } from 'node:zlib'
import { readFileSync, readdirSync } from 'node:fs'

// jjwt picks the HMAC size from the secret length (JwtUtil uses signWith(key)).
export function javaAlgorithm(secret) {
  const bytes = Buffer.byteLength(secret)
  if (bytes < 32) throw new Error('JWT secret shorter than 32 bytes')
  return bytes >= 64 ? 'HS512' : bytes >= 48 ? 'HS384' : 'HS256'
}

export const verifyToken = (token, secret) =>
  jwt.verify(token, secret, { algorithms: [javaAlgorithm(secret)] })

export const signToken = (email, tokenVersion, type, secret, seconds) =>
  jwt.sign({ type, tokenVersion }, secret, {
    algorithm: javaAlgorithm(secret), subject: email, expiresIn: seconds,
  })

// Postgres "timestamp without time zone" text to the string Jackson writes for LocalDateTime.
export const javaDateTime = (text) => text.replace(' ', 'T')

export function configurePgTypes() {
  pg.types.setTypeParser(pg.types.builtins.INT8, (value) => {
    const number = Number(value)
    if (!Number.isSafeInteger(number)) throw new Error(`int8 ${value} is not a safe integer`)
    return number
  })
  pg.types.setTypeParser(pg.types.builtins.TIMESTAMP, javaDateTime)
}

// Flyway's checksum: CRC32 over every line without its terminator, as a signed int.
export function flywayChecksum(file) {
  const lines = readFileSync(file, 'utf8').replace(/^﻿/, '').split(/\r\n|\n|\r/)
  if (lines.at(-1) === '') lines.pop()
  return lines.reduce((crc, line) => crc32(line, crc), 0) | 0
}

// Startup guard: refuse a database whose history differs from the migration files.
export async function checkSchema(client, directory, expectedVersion) {
  const { rows } = await client.query(
    'select version, script, checksum, success from flyway_schema_history where version is not null order by installed_rank')
  if (rows.some((row) => !row.success)) throw new Error('a migration failed')
  const latest = rows.at(-1)?.version
  if (latest !== expectedVersion) throw new Error(`schema is at ${latest}, expected ${expectedVersion}`)
  const files = readdirSync(directory).filter((name) => /^V\d+__.*\.sql$/.test(name))
  if (files.length !== rows.length) throw new Error(`${files.length} files but ${rows.length} applied`)
  for (const row of rows) {
    if (flywayChecksum(`${directory}/${row.script}`) !== row.checksum) {
      throw new Error(`checksum differs for ${row.script}`)
    }
  }
  return rows.length
}
