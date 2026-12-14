import { afterEach, describe, expect, it, vi } from 'vitest'

import i18n, { applyLanguage, loadSpacesNamespace } from '@/i18n'
import {
  LANGUAGE_STORAGE_KEY,
  browserLanguage,
  readStoredLanguage,
  rememberLanguage,
  resolveLanguage,
} from '@/i18n/language'

const NONE = { preference: null, stored: null, instance: null, browser: null } as const

afterEach(async () => {
  vi.restoreAllMocks()
  rememberLanguage('fr')
  await applyLanguage('fr')
  window.localStorage.clear()
})

describe('choix de la langue', () => {
  it("suit la préférence, puis le choix gardé, puis l'instance, puis le navigateur, puis le français", () => {
    expect(resolveLanguage({ preference: 'en', stored: 'fr', instance: 'fr', browser: 'fr' })).toBe(
      'en',
    )
    expect(resolveLanguage({ ...NONE, stored: 'en', instance: 'fr', browser: 'fr' })).toBe('en')
    expect(resolveLanguage({ ...NONE, instance: 'en', browser: 'fr' })).toBe('en')
    expect(resolveLanguage({ ...NONE, browser: 'en' })).toBe('en')
    expect(resolveLanguage(NONE)).toBe('fr')
  })

  it('reconnaît la langue du navigateur par sa première partie et ignore les autres langues', () => {
    expect(browserLanguage(['de-DE', 'en-US', 'fr'])).toBe('en')
    expect(browserLanguage(['fr-CA'])).toBe('fr')
    expect(browserLanguage(['de', 'es'])).toBeNull()
    expect(browserLanguage([])).toBeNull()
  })

  it('garde le choix sur le navigateur, et pour la visite quand le stockage est refusé', () => {
    rememberLanguage('en')
    expect(window.localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('en')

    vi.spyOn(Storage.prototype, 'setItem').mockImplementation((): never => {
      throw new Error('refusé')
    })
    rememberLanguage('fr')
    expect(readStoredLanguage()).toBe('fr')
  })
})

describe('chargement des langues', () => {
  it("charge l'anglais à la demande, garde le français en repli et pose la langue de la page", async () => {
    expect(i18n.hasResourceBundle('en', 'common')).toBe(false)

    await applyLanguage('en')

    expect(i18n.language).toBe('en')
    expect(i18n.hasResourceBundle('en', 'common')).toBe(true)
    expect(document.documentElement.lang).toBe('en')
    // Une clé absente de l'anglais se lit en français.
    i18n.addResource('fr', 'common', 'onlyInFrench', 'Seulement en français')
    expect(i18n.t('onlyInFrench' as string as 'ui.close')).toBe('Seulement en français')
  })

  it('charge un espace de noms différé dans la langue affichée et en français', async () => {
    await applyLanguage('en')
    await loadSpacesNamespace()

    expect(i18n.hasResourceBundle('en', 'spaces')).toBe(true)
    expect(i18n.hasResourceBundle('fr', 'spaces')).toBe(true)
  })

  it("une demande plus récente l'emporte sur un chargement en cours", async () => {
    const english: Promise<void> = applyLanguage('en')
    const french: Promise<void> = applyLanguage('fr')
    await Promise.all([english, french])

    expect(i18n.language).toBe('fr')
    expect(document.documentElement.lang).toBe('fr')
  })
})
