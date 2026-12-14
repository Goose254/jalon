// -- Imports bibliothèques --
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import type { Language } from '@jalon/shared'

// -- Imports internes --
import { useInstance } from '@/hooks/useInstance'
import { applyLanguage } from '@/i18n'
import {
  browserLanguage,
  readStoredLanguage,
  rememberLanguage,
  resolveLanguage,
} from '@/i18n/language'

/**
 * Affiche l'interface dans la langue qui revient à cet écran : la préférence de la personne connectée quand elle est
 * donnée, sinon le choix de ce navigateur, la langue de l'instance ou celle du navigateur. Une préférence est aussi
 * gardée sur le navigateur, pour que la visite suivante s'ouvre directement dans sa langue. Vrai quand l'interface est
 * déjà dans cette langue : un écran peut attendre ce moment pour ne pas s'afficher dans l'autre.
 */
export const useApplyLanguage = (preference: Language | null = null): boolean => {
  const { i18n } = useTranslation()
  const instance = useInstance().data
  const target: Language = resolveLanguage({
    preference,
    stored: readStoredLanguage(),
    instance: instance?.configured === true ? instance.language : null,
    browser: browserLanguage(),
  })

  useEffect((): void => {
    if (preference !== null) {
      rememberLanguage(preference)
    }
    void applyLanguage(target)
  }, [preference, target])

  return i18n.language === target
}
