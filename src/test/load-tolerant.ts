import { vi } from 'vitest'

// Import from test files that render big trees: the default 5 s per-test limit is too tight when the
// whole suite runs in parallel on a loaded machine. Applies to the importing file only, not globally.
vi.setConfig({ testTimeout: 30000, hookTimeout: 30000 })
