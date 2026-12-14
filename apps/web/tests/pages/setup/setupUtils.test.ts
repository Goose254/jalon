import type { SetupState } from '@jalon/shared'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { allChecks, clockSkewMinutes, hasFailure } from '@/pages/setup/clientChecks.utils'
import {
  clearSetupStorage,
  readInvitationToken,
  readStep,
  saveInvitationToken,
  saveStep,
  takeSetupToken,
} from '@/pages/setup/setup-token.utils'
import { isStepName, reachableStep } from '@/pages/setup/steps.utils'

const TOKEN = 'T'.repeat(43)

const state = (overrides: Partial<SetupState> = {}): SetupState => ({
  checks: [
    { id: 'https', status: 'warning' },
    { id: 'encryptionKey', status: 'ok' },
    { id: 'mail', status: 'warning' },
    { id: 'migrations', status: 'ok' },
    { id: 'attachments', status: 'ok' },
  ],
  serverTime: '2026-11-20T10:00:00.000Z',
  appOrigin: 'http://localhost:5180',
  instance: {
    name: 'Jalon',
    timezone: 'Europe/Paris',
    dateFormat: 'long',
    language: 'fr',
    saved: false,
  },
  mail: { configured: false, fromEnvironment: false },
  administratorPending: false,
  ...overrides,
})

describe('allChecks', () => {
  const now: number = Date.parse('2026-11-20T10:00:00.000Z')

  it("liste les sept diagnostics dans l'ordre, ceux du navigateur compris", () => {
    const checks = allChecks(state(), 'http://localhost:5180', now)

    expect(checks.map((check) => check.id)).toEqual([
      'origin',
      'https',
      'encryptionKey',
      'mail',
      'migrations',
      'attachments',
      'clock',
    ])
    expect(checks.every((check) => check.status !== 'failure')).toBe(true)
  })

  it("signale une adresse de navigateur qui n'est pas celle du serveur", () => {
    const checks = allChecks(state(), 'http://127.0.0.1:5180', now)

    expect(checks[0]).toEqual({ id: 'origin', status: 'failure' })
    expect(hasFailure(checks)).toBe(true)
  })

  it("avertit d'un écart d'horloge de plusieurs minutes, pas d'une seconde", () => {
    expect(allChecks(state(), 'http://localhost:5180', now + 1000).at(-1)?.status).toBe('ok')
    expect(allChecks(state(), 'http://localhost:5180', now + 5 * 60_000).at(-1)?.status).toBe(
      'warning',
    )
    expect(clockSkewMinutes('2026-11-20T10:00:00.000Z', now - 7 * 60_000)).toBe(7)
  })
})

describe('reachableStep', () => {
  it("n'avance pas sans identité enregistrée, ni sans invitation d'administrateur vivante", () => {
    expect(reachableStep('mail', state(), false)).toBe('instance')
    expect(reachableStep('administrator', state(), false)).toBe('instance')
    expect(reachableStep('security', state(), true)).toBe('instance')
    const saved = state({ instance: { ...state().instance, saved: true } })
    expect(reachableStep('mail', saved, false)).toBe('mail')
    expect(reachableStep('security', saved, false)).toBe('administrator')
    expect(reachableStep('security', { ...saved, administratorPending: true }, true)).toBe(
      'security',
    )
  })

  it("reconnaît un nom d'étape", () => {
    expect(isStepName('mail')).toBe(true)
    expect(isStepName('done')).toBe(false)
    expect(isStepName(null)).toBe(false)
  })
})

describe("jeton de l'installation en session", () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/installation')
    window.sessionStorage.clear()
  })

  afterEach(() => {
    window.history.replaceState(null, '', '/')
  })

  it('lit le jeton du fragment, le garde en session et efface le fragment', () => {
    window.history.replaceState(null, '', `/installation#${TOKEN}`)

    expect(takeSetupToken()).toBe(TOKEN)
    expect(window.location.hash).toBe('')
    expect(window.location.pathname).toBe('/installation')
    expect(takeSetupToken()).toBe(TOKEN)
  })

  it("ignore un fragment qui n'a pas la forme d'un jeton", () => {
    window.history.replaceState(null, '', '/installation#abc')

    expect(takeSetupToken()).toBeNull()
  })

  it('efface tout à la fin', () => {
    window.history.replaceState(null, '', `/installation#${TOKEN}`)
    takeSetupToken()
    saveInvitationToken('I'.repeat(43))
    saveStep('mail')

    expect([readInvitationToken(), readStep()]).toEqual(['I'.repeat(43), 'mail'])
    clearSetupStorage()
    expect([takeSetupToken(), readInvitationToken(), readStep()]).toEqual([null, null, null])
  })
})
