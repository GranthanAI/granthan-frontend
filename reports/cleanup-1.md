# Cleanup 1

- ESLint: 9 findings fixed, `npm run lint` exits 0. PlanEditorPage derives the initial draft with useMemo instead of setState in an effect; ReasonDialog and useCheckoutFlow write refs in effects; checkout-env uses if/else; AuthPages uses `useWatch`; admin-plans test types the sent body instead of `any`.
- vitest: `pool: 'vmThreads'` (and `maxWorkers: 4`) only when `process.platform === 'win32'`.
- Flakes under load: `configure({ asyncUtilTimeout: 8000 })` in src/test/setup.ts (findBy/waitFor); `src/test/load-tolerant.ts` (`vi.setConfig` 30 s test/hook timeout, per importing file, not global) imported by the 13 files that timed out under load (admin-money, admin-plans, billing-followups, billing-notices, billing-settings, chat-flow, checkout, org-invite-flow, selection-branching, tools-and-documents, ui, youtube, notes); chat-flow's own waitFor helper default raised 3 s -> 20 s; admin-plans download and notes Markdown preview waits raised.
- Verified: typecheck, lint, `vite build --mode development` pass; full `npm run test` run twice after the final change: 47 files / 791 tests green both times.
