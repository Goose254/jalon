import { describe, expect, it } from 'vitest'

import { UsageError } from '../../../src/cli/import-jira-args.js'
import { parseMaintenanceArgs } from '../../../src/cli/maintenance-run.js'
import { parseRotateArgs } from '../../../src/cli/secrets-rotate.js'

describe('arguments de secrets:rotate', () => {
  it('lit --check et --summary, dans n importe quel ordre', () => {
    expect(parseRotateArgs([])).toEqual({ check: false, summary: false })
    expect(parseRotateArgs(['--summary', '--check'])).toEqual({ check: true, summary: true })
  })

  it('refuse toute autre option', () => {
    expect(() => parseRotateArgs(['--force'])).toThrow(UsageError)
    expect(() => parseRotateArgs(['pages'])).toThrow(UsageError)
  })
})

describe('arguments de maintenance:run', () => {
  it('prend une tâche au plus', () => {
    expect(parseMaintenanceArgs([])).toEqual({ job: null })
    expect(parseMaintenanceArgs(['api.prune-idempotency'])).toEqual({
      job: 'api.prune-idempotency',
    })
    expect(() => parseMaintenanceArgs(['a', 'b'])).toThrow(UsageError)
  })
})
