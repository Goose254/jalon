// -- Imports bibliothèques --
import { initReactI18next } from 'react-i18next'
import { DEFAULT_LANGUAGE as SHARED_DEFAULT_LANGUAGE, isLanguage } from '@jalon/shared'
import type { Language } from '@jalon/shared'
import i18n from 'i18next'
import type { BackendModule, ReadCallback, ResourceKey } from 'i18next'

// -- Imports internes --
import { readStoredLanguage } from '@/i18n/language'
import account from '@/i18n/locales/fr/account.json'
import admin from '@/i18n/locales/fr/admin.json'
import auth from '@/i18n/locales/fr/auth.json'
import common from '@/i18n/locales/fr/common.json'
import gitlab from '@/i18n/locales/fr/gitlab.json'
import guests from '@/i18n/locales/fr/guests.json'
import overview from '@/i18n/locales/fr/overview.json'
import planning from '@/i18n/locales/fr/planning.json'
import projectSettings from '@/i18n/locales/fr/projectSettings.json'
import projects from '@/i18n/locales/fr/projects.json'
import releases from '@/i18n/locales/fr/releases.json'
import tickets from '@/i18n/locales/fr/tickets.json'
import { setFormatLanguage } from '@/utils/locale.utils'

export const DEFAULT_LANGUAGE: Language = SHARED_DEFAULT_LANGUAGE
export const DEFAULT_NAMESPACE: string = 'common'

// Un espace de noms par zone de l'application : `common` (coquille, primitives), `auth` (connexion,
// invitation, activation), `admin` (administration), `account` (sécurité du compte), `projects` (projets),
// `projectSettings` (workflow et champs d'un projet), `tickets` (liste, création et fiche d'un ticket),
// `releases` (versions, epics et feuille de route), `planning` (tableau, backlog et sprints), `gitlab` (lien avec GitLab :
// intégrations de l'instance, réglages d'un projet et panneau de développement d'un ticket), `guests` (accès invité :
// l'espace des invités, les partages et les réglages côté membres). `spaces` (documents :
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
  'guests',
]

type LocaleModule = { default: ResourceKey }

// Le français est livré avec l'application, sauf les trois espaces chargés avec leurs écrans ; l'anglais se charge
// entier à la demande, un fichier par espace de noms : une personne qui lit le français ne télécharge rien de plus.
const LAZY_FILES: Record<string, () => Promise<LocaleModule>> = {
  ...import.meta.glob<LocaleModule>([
    '@/i18n/locales/fr/spaces.json',
    '@/i18n/locales/fr/integrations.json',
    '@/i18n/locales/fr/settings.json',
  ]),
  ...import.meta.glob<LocaleModule>('@/i18n/locales/en/*.json'),
}

const FILE_PATTERN: RegExp = /\/locales\/(\w+)\/(\w+)\.json$/

const lazyFile = (language: string, namespace: string): (() => Promise<LocaleModule>) | null =>
  Object.entries(LAZY_FILES).find(([path]: [string, () => Promise<LocaleModule>]): boolean => {
    const match: RegExpExecArray | null = FILE_PATTERN.exec(path)

    return match?.[1] === language && match[2] === namespace
  })?.[1] ?? null

/** Lit un espace de noms qui n'est pas livré ; un fichier absent laisse le repli français répondre. */
const lazyBackend: BackendModule = {
  type: 'backend',
  init: (): void => {},
  read: (language: string, namespace: string, callback: ReadCallback): void => {
    const load: (() => Promise<LocaleModule>) | null = lazyFile(language, namespace)
    if (load === null) {
      callback(null, {})

      return
    }
    load().then(
      (module: LocaleModule): void => callback(null, module.default),
      (error: unknown): void =>
        callback(error instanceof Error ? error : new Error(String(error)), null),
    )
  },
}

/** Pose la langue sur la page et sur les formats de dates et de nombres. */
const syncDocument = (language: string): void => {
  const resolved: Language = isLanguage(language) ? language : DEFAULT_LANGUAGE
  setFormatLanguage(resolved)
  document.documentElement.lang = resolved
}

const initialLanguage: Language = readStoredLanguage() ?? DEFAULT_LANGUAGE

i18n.on('languageChanged', syncDocument)

void i18n
  .use(lazyBackend)
  .use(initReactI18next)
  .init({
    lng: initialLanguage,
    fallbackLng: DEFAULT_LANGUAGE,
    supportedLngs: ['fr', 'en'],
    defaultNS: DEFAULT_NAMESPACE,
    ns: [...NAMESPACES],
    partialBundledLanguages: true,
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
        guests,
      },
    },
    interpolation: { escapeValue: false },
  })

export default i18n

/** Prête quand les textes de la langue de départ sont chargés : immédiat en français. */
export const i18nReady: Promise<void> = new Promise<void>((resolve: () => void): void => {
  if (i18n.isInitialized) {
    resolve()
  } else {
    i18n.on('initialized', (): void => resolve())
  }
})

/** Dernière langue demandée : une demande plus récente l'emporte sur un chargement encore en cours. */
let requested: Language = initialLanguage

/**
 * Passe l'interface dans une langue, après en avoir chargé les textes : l'écran ne change qu'une fois, sans montrer de
 * clé. Sans effet quand c'est déjà la langue affichée.
 */
export const applyLanguage = async (language: Language): Promise<void> => {
  requested = language
  if (i18n.language === language) {
    return
  }
  await i18n.loadLanguages(language)
  if (requested === language) {
    await i18n.changeLanguage(language)
  }
}

/** Charge les textes des documents ; sans effet s'ils le sont déjà. À attendre avant d'afficher un écran des documents. */
export const loadSpacesNamespace = async (): Promise<void> => {
  await i18n.loadNamespaces('spaces')
}

/** Charge les textes des intégrations (comptes de service, webhooks) ; sans effet s'ils le sont déjà. À attendre avant d'afficher leurs écrans. */
export const loadIntegrationsNamespace = async (): Promise<void> => {
  await i18n.loadNamespaces('integrations')
}

/** Charge les textes de l'installation et des paramètres de l'instance ; sans effet s'ils le sont déjà. À attendre avant d'afficher leurs écrans. */
export const loadSettingsNamespace = async (): Promise<void> => {
  await i18n.loadNamespaces('settings')
}
