import { afterEach, expect, test, vi } from 'vitest'
import { youtubeEnabled } from '@/lib/config'

afterEach(() => vi.unstubAllEnvs())

test('YouTube is off unless the flag says so', () => {
  vi.stubEnv('VITE_YOUTUBE_ENABLED', '')
  expect(youtubeEnabled()).toBe(false)
  vi.stubEnv('VITE_YOUTUBE_ENABLED', 'false')
  expect(youtubeEnabled()).toBe(false)
  vi.stubEnv('VITE_YOUTUBE_ENABLED', 'true')
  expect(youtubeEnabled()).toBe(true)
})
