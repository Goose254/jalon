import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { errorBodyOf, failure, ToolTimeout } from '../../src/mcp/mcp-errors.js'
import { withTimeout } from '../../src/mcp/mcp-timeout.js'

describe('withTimeout', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('rend le résultat d un travail assez rapide', async () => {
    await expect(withTimeout(Promise.resolve(7), 1000)).resolves.toBe(7)
  })

  it('répond `timeout` quand le travail dépasse le délai, avec une consigne de relecture', async () => {
    const never = new Promise<number>(() => undefined)
    const pending = withTimeout(never, 1000)
    const caught = pending.catch((error: unknown) => error)
    await vi.advanceTimersByTimeAsync(1001)

    const error = await caught
    expect(error).toBeInstanceOf(ToolTimeout)
    expect(errorBodyOf(error).error).toMatchObject({ status: 504, reason: 'timeout' })
    const result = failure(error)
    expect(result.isError).toBe(true)
    expect(JSON.stringify(result.content)).toContain('read the resource before retrying')
  })
})
