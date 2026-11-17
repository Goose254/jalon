import type account from '@/i18n/locales/fr/account.json'
import type admin from '@/i18n/locales/fr/admin.json'
import type auth from '@/i18n/locales/fr/auth.json'
import type common from '@/i18n/locales/fr/common.json'
import type projects from '@/i18n/locales/fr/projects.json'

// Clés de traduction typées : une clé inconnue ne compile pas.
declare module 'i18next' {
  // Seule une interface peut compléter, par fusion de déclaration, celle d'i18next.
  // eslint-disable-next-line @typescript-eslint/consistent-type-definitions
  interface CustomTypeOptions {
    defaultNS: 'common'
    resources: {
      common: typeof common
      auth: typeof auth
      admin: typeof admin
      account: typeof account
      projects: typeof projects
    }
  }
}
