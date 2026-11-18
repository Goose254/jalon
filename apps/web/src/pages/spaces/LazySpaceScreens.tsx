// -- Imports bibliothèques --
import {
  lazy,
  Suspense,
  type ComponentType,
  type LazyExoticComponent,
  type ReactElement,
} from 'react'

// -- Imports internes --
import { PageLoader } from '@/components/ui/molecules/feedback/PageLoader'
import { loadSpacesNamespace } from '@/i18n'

/** Écran chargé à la demande avec les textes des documents, que l'écran lit dès son premier rendu. */
const lazyScreen = (
  load: () => Promise<Record<string, ComponentType>>,
  name: string,
): LazyExoticComponent<ComponentType> =>
  lazy(async (): Promise<{ default: ComponentType }> => {
    const [module] = await Promise.all([load(), loadSpacesNamespace()])

    return { default: module[name] as ComponentType }
  })

// Les écrans des documents (arbre en glisser-déposer, éditeur de page, réglages, administration) forment des
// fichiers à part, chargés à la première ouverture.
const SpaceRoute = lazyScreen(
  (): Promise<Record<string, ComponentType>> => import('@/pages/spaces/SpaceRoute'),
  'SpaceRoute',
)

const SpacesPage = lazyScreen(
  (): Promise<Record<string, ComponentType>> => import('@/pages/spaces/SpacesPage'),
  'SpacesPage',
)

const SpacePage = lazyScreen(
  (): Promise<Record<string, ComponentType>> => import('@/pages/spaces/SpacePage'),
  'SpacePage',
)

const SettingsArea = lazyScreen(
  (): Promise<Record<string, ComponentType>> => import('@/pages/spaces/settings/SpaceSettingsArea'),
  'SpaceSettingsArea',
)

const SettingsIndex = lazyScreen(
  (): Promise<Record<string, ComponentType>> =>
    import('@/pages/spaces/settings/SpaceSettingsIndex'),
  'SpaceSettingsIndex',
)

const GeneralTab = lazyScreen(
  (): Promise<Record<string, ComponentType>> => import('@/pages/spaces/settings/SpaceGeneralTab'),
  'SpaceGeneralTab',
)

const MembersTab = lazyScreen(
  (): Promise<Record<string, ComponentType>> => import('@/pages/spaces/settings/SpaceMembersTab'),
  'SpaceMembersTab',
)

const AdminSpaces = lazyScreen(
  (): Promise<Record<string, ComponentType>> => import('@/pages/admin/spaces/AdminSpacesPage'),
  'AdminSpacesPage',
)

const AdminOrphans = lazyScreen(
  (): Promise<Record<string, ComponentType>> => import('@/pages/admin/spaces/AdminPageOrphansPage'),
  'AdminPageOrphansPage',
)

const DocumentsTab = lazyScreen(
  (): Promise<Record<string, ComponentType>> => import('@/pages/spaces/ProjectDocumentsTab'),
  'ProjectDocumentsTab',
)

/** Racine et pages d'un espace, chargées à la demande. */
export const LazySpaceRoute = (): ReactElement => (
  <Suspense fallback={<PageLoader />}>
    <SpaceRoute />
  </Suspense>
)

/** Onglet « Documents » d'un projet, chargé à la demande. */
export const LazyProjectDocumentsTab = (): ReactElement => (
  <Suspense fallback={<PageLoader />}>
    <DocumentsTab />
  </Suspense>
)

/** Liste des espaces, chargée à la demande. */
export const LazySpacesPage = (): ReactElement => (
  <Suspense fallback={<PageLoader />}>
    <SpacesPage />
  </Suspense>
)

/** Page d'un espace (résolution par la clé), chargée à la demande. */
export const LazySpacePage = (): ReactElement => (
  <Suspense fallback={<PageLoader />}>
    <SpacePage />
  </Suspense>
)

/** Zone des paramètres d'un espace, chargée à la demande. */
export const LazySpaceSettingsArea = (): ReactElement => (
  <Suspense fallback={<PageLoader />}>
    <SettingsArea />
  </Suspense>
)

/** Adresse nue des paramètres d'un espace, chargée à la demande. */
export const LazySpaceSettingsIndex = (): ReactElement => (
  <Suspense fallback={<PageLoader />}>
    <SettingsIndex />
  </Suspense>
)

/** Réglages généraux d'un espace, chargés à la demande. */
export const LazySpaceGeneralTab = (): ReactElement => (
  <Suspense fallback={<PageLoader />}>
    <GeneralTab />
  </Suspense>
)

/** Membres d'un espace, chargés à la demande. */
export const LazySpaceMembersTab = (): ReactElement => (
  <Suspense fallback={<PageLoader />}>
    <MembersTab />
  </Suspense>
)

/** Espaces de l'instance (administration), chargés à la demande. */
export const LazyAdminSpacesPage = (): ReactElement => (
  <Suspense fallback={<PageLoader />}>
    <AdminSpaces />
  </Suspense>
)

/** Pages restreintes sans lecteur (administration), chargées à la demande. */
export const LazyAdminPageOrphansPage = (): ReactElement => (
  <Suspense fallback={<PageLoader />}>
    <AdminOrphans />
  </Suspense>
)
