import { Redis } from '@upstash/redis'

// Upstash Redis client for caching, rate limiting, and session storage.
// Credentials are read from environment variables.
// Set UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN in your .env file.
// Get these from: https://console.upstash.com/redis

let _redis: Redis | null = null

export function getRedis(): Redis | null {
  if (_redis) return _redis

  const url = import.meta.env.UPSTASH_REDIS_REST_URL || import.meta.env.VITE_UPSTASH_REDIS_REST_URL
  const token = import.meta.env.UPSTASH_REDIS_REST_TOKEN || import.meta.env.VITE_UPSTASH_REDIS_REST_TOKEN

  if (!url || !token) {
    console.warn('Upstash Redis not configured: missing UPSTASH_REDIS_REST_URL or UPSTASH_REDIS_REST_TOKEN')
    return null
  }

  _redis = new Redis({ url, token })
  return _redis
}

// Default export is the factory function so callers can do:
//   import redis from '@/lib/redis'
//   const r = redis()
//   if (r) { await r.set('key', 'value') }
export default getRedis
