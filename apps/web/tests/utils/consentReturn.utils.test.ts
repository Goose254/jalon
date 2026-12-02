import { afterEach, describe, expect, it } from 'vitest'

import {
  consentPath,
  forgetConsentReturn,
  isRequestId,
  rememberConsent,
  takeConsentReturn,
} from '@/utils/consentReturn.utils'

afterEach(() => {
  window.sessionStorage.clear()
})

describe("retour vers l'écran de consentement", () => {
  const id: string = 'b'.repeat(43)

  it("ne rend qu'une fois l'écran de la demande retenue", () => {
    rememberConsent(id)

    expect(takeConsentReturn()).toBe(`/assistant/autoriser?demande=${id}`)
    expect(takeConsentReturn()).toBeNull()
  })

  it("ignore toute valeur qui n'a pas la forme d'un identifiant : jamais d'adresse libre", () => {
    rememberConsent('https://attaquant.example.com')
    expect(takeConsentReturn()).toBeNull()

    window.sessionStorage.setItem('jalon.consentReturn', '//attaquant.example.com/x')
    expect(takeConsentReturn()).toBeNull()
    expect(isRequestId(null)).toBe(false)
    expect(consentPath(id)).toBe(`/assistant/autoriser?demande=${id}`)
  })

  it.each([
    ['trop court', 'b'.repeat(42)],
    ['trop long', 'b'.repeat(44)],
    ['avec un caractère hors base64url', `${'b'.repeat(42)}=`],
    ['avec une suite de paramètres', `${'b'.repeat(43)}&redirect=x`],
    ['avec un chemin', `/${'b'.repeat(42)}`],
    ['avec un retour à la ligne', `${'b'.repeat(43)}\n`],
  ])("n'accepte que la forme exacte d'un identifiant : refuse une valeur %s", (_label, value) => {
    window.sessionStorage.setItem('jalon.consentReturn', value)

    expect(takeConsentReturn()).toBeNull()
    expect(window.sessionStorage.getItem('jalon.consentReturn')).toBeNull()
  })

  it("la destination n'est que l'écran de consentement avec l'identifiant, et rien d'autre du stockage", () => {
    window.sessionStorage.setItem('jalon.next', '/administration')
    rememberConsent(id)

    expect(takeConsentReturn()).toBe(`/assistant/autoriser?demande=${id}`)
  })

  it('oublie la demande retenue à la sortie', () => {
    rememberConsent(id)
    forgetConsentReturn()

    expect(takeConsentReturn()).toBeNull()
  })
})
