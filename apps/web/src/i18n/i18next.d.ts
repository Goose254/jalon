import type account from '@/i18n/locales/fr/account.json'
import type admin from '@/i18n/locales/fr/admin.json'
import type auth from '@/i18n/locales/fr/auth.json'
import type common from '@/i18n/locales/fr/common.json'
import type gitlab from '@/i18n/locales/fr/gitlab.json'
import type guests from '@/i18n/locales/fr/guests.json'
import type integrations from '@/i18n/locales/fr/integrations.json'
import type overview from '@/i18n/locales/fr/overview.json'
import type planning from '@/i18n/locales/fr/planning.json'
import type projectSettings from '@/i18n/locales/fr/projectSettings.json'
import type projects from '@/i18n/locales/fr/projects.json'
import type releases from '@/i18n/locales/fr/releases.json'
import type settings from '@/i18n/locales/fr/settings.json'
import type spaces from '@/i18n/locales/fr/spaces.json'
import type tickets from '@/i18n/locales/fr/tickets.json'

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
      tickets: typeof tickets
      projectSettings: typeof projectSettings
      releases: typeof releases
      planning: typeof planning
      gitlab: typeof gitlab
      spaces: typeof spaces
      integrations: typeof integrations
      settings: typeof settings
      overview: typeof overview
      guests: typeof guests
    }
  }
}
