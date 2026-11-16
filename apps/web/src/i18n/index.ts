// -- Imports bibliothèques --
import { initReactI18next } from 'react-i18next'
import i18n from 'i18next'

// -- Imports internes --
import account from '@/i18n/locales/fr/account.json'
import admin from '@/i18n/locales/fr/admin.json'
import auth from '@/i18n/locales/fr/auth.json'
import common from '@/i18n/locales/fr/common.json'

export const DEFAULT_LANGUAGE: string = 'fr'
export const DEFAULT_NAMESPACE: string = 'common'

// Un espace de noms par zone de l'application : `common` (coquille, primitives), `auth` (connexion,
// invitation, activation), `admin` (administration), `account` (sécurité du compte).
export const NAMESPACES: readonly string[] = [DEFAULT_NAMESPACE, 'auth', 'admin', 'account']

// L'interface n'existe qu'en français : aucune détection de langue ni chargement différé.
void i18n.use(initReactI18next).init({
  lng: DEFAULT_LANGUAGE,
  fallbackLng: DEFAULT_LANGUAGE,
  defaultNS: DEFAULT_NAMESPACE,
  ns: [...NAMESPACES],
  resources: { [DEFAULT_LANGUAGE]: { common, auth, admin, account } },
  interpolation: { escapeValue: false },
})

export default i18n
