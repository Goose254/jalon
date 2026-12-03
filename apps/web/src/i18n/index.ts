// -- Imports bibliothèques --
import { initReactI18next } from 'react-i18next'
import i18n from 'i18next'

// -- Imports internes --
import account from '@/i18n/locales/fr/account.json'
import admin from '@/i18n/locales/fr/admin.json'
import auth from '@/i18n/locales/fr/auth.json'
import common from '@/i18n/locales/fr/common.json'
import gitlab from '@/i18n/locales/fr/gitlab.json'
import overview from '@/i18n/locales/fr/overview.json'
import planning from '@/i18n/locales/fr/planning.json'
import projectSettings from '@/i18n/locales/fr/projectSettings.json'
import projects from '@/i18n/locales/fr/projects.json'
import releases from '@/i18n/locales/fr/releases.json'
import tickets from '@/i18n/locales/fr/tickets.json'

export const DEFAULT_LANGUAGE: string = 'fr'
export const DEFAULT_NAMESPACE: string = 'common'

// Un espace de noms par zone de l'application : `common` (coquille, primitives), `auth` (connexion,
// invitation, activation), `admin` (administration), `account` (sécurité du compte), `projects` (projets),
// `projectSettings` (workflow et champs d'un projet), `tickets` (liste, création et fiche d'un ticket),
// `releases` (versions, epics et feuille de route), `planning` (tableau, backlog et sprints), `gitlab` (lien avec GitLab :
// intégrations de l'instance, réglages d'un projet et panneau de développement d'un ticket). `spaces` (documents :
// espaces, arbre de pages, éditeur collaboratif, historique, restrictions) se charge à part, avec les écrans qui le lisent.
export const NAMESPACES: readonly string[] = [
  DEFAULT_NAMESPACE,
  'auth',
  'admin',
  'account',
  'projects',
  'projectSettings',
  'tickets',
  'releases',
  'planning',
  'gitlab',
  'overview',
]

// L'interface n'existe qu'en français : aucune détection de langue ni chargement différé.
void i18n.use(initReactI18next).init({
  lng: DEFAULT_LANGUAGE,
  fallbackLng: DEFAULT_LANGUAGE,
  defaultNS: DEFAULT_NAMESPACE,
  ns: [...NAMESPACES],
  resources: {
    [DEFAULT_LANGUAGE]: {
      common,
      auth,
      admin,
      account,
      projects,
      projectSettings,
      tickets,
      releases,
      planning,
      gitlab,
      overview,
    },
  },
  interpolation: { escapeValue: false },
})

export default i18n

/** Charge les textes des documents ; sans effet s'ils le sont déjà. À attendre avant d'afficher un écran des documents. */
export const loadSpacesNamespace = async (): Promise<void> => {
  if (!i18n.hasResourceBundle(DEFAULT_LANGUAGE, 'spaces')) {
    const bundle: { default: Record<string, unknown> } =
      await import('@/i18n/locales/fr/spaces.json')
    i18n.addResourceBundle(DEFAULT_LANGUAGE, 'spaces', bundle.default, true, true)
  }
}

/** Charge les textes des intégrations (comptes de service, webhooks) ; sans effet s'ils le sont déjà. À attendre avant d'afficher leurs écrans. */
export const loadIntegrationsNamespace = async (): Promise<void> => {
  if (!i18n.hasResourceBundle(DEFAULT_LANGUAGE, 'integrations')) {
    const bundle: { default: Record<string, unknown> } =
      await import('@/i18n/locales/fr/integrations.json')
    i18n.addResourceBundle(DEFAULT_LANGUAGE, 'integrations', bundle.default, true, true)
  }
}

/** Charge les textes de l'installation et des paramètres de l'instance ; sans effet s'ils le sont déjà. À attendre avant d'afficher leurs écrans. */
export const loadSettingsNamespace = async (): Promise<void> => {
  if (!i18n.hasResourceBundle(DEFAULT_LANGUAGE, 'settings')) {
    const bundle: { default: Record<string, unknown> } =
      await import('@/i18n/locales/fr/settings.json')
    i18n.addResourceBundle(DEFAULT_LANGUAGE, 'settings', bundle.default, true, true)
  }
}
