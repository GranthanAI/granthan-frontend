import { afterEach, expect, test, vi } from 'vitest'
import { youtubeEnabled } from '@/lib/config'

afterEach(() => vi.unstubAllEnvs())

test('YouTube is off unless the flag says so', () => {
  vi.stubEnv('VITE_ENABLE_YOUTUBE', '')
  expect(youtubeEnabled()).toBe(false)
  vi.stubEnv('VITE_ENABLE_YOUTUBE', 'false')
  expect(youtubeEnabled()).toBe(false)
  vi.stubEnv('VITE_ENABLE_YOUTUBE', 'true')
  expect(youtubeEnabled()).toBe(true)
})
