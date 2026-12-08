// -- Imports bibliothèques --
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import {
  CRUMB_KEYS,
  PROJECT_CRUMB_KEYS,
  SETTINGS_CRUMB_KEYS,
} from '@/components/ui/organisms/layouts/constants/shell.constants'
import type { BreadcrumbItem } from '@/components/ui/organisms/types/layout.types'
import { useProjectQuery } from '@/hooks/projects/useProjectQueries'
import { usePageQuery } from '@/hooks/spaces/usePageQueries'
import { useSpaceByKey } from '@/hooks/spaces/useSpaceQueries'
import {
  PROJECT_TABS,
  projectDocumentsPath,
  projectHomePath,
  projectPath,
  projectSettingsPath,
  ROUTES,
  SPACE_SETTINGS,
  spacePath,
  spaceSettingsPath,
} from '@/router/constants'

/**
 * Fil d'Ariane d'un chemin de la coque. Dans un projet, il nomme le projet puis l'onglet et, pour les
 * paramètres, la section ; un ticket ajoute sa clé. La dernière entrée est la page courante, sans lien.
 */
export const useShellCrumbs = (pathname: string): BreadcrumbItem[] => {
  const { t } = useTranslation()
  const [, space, projectId = '', tab, rest] = pathname.split('/')
  const inProject: boolean = `/${space ?? ''}` === ROUTES.projects && projectId !== ''
  const inSpace: boolean = `/${space ?? ''}` === ROUTES.spaces && projectId !== ''
  const project = useProjectQuery(inProject ? projectId : '').data
  const documentSpace = useSpaceByKey(inSpace ? decodeURIComponent(projectId) : '').space
  // La page ouverte nomme la dernière entrée ; sa lecture est celle de la page elle-même, déjà en cache.
  const pageId: string =
    inSpace && tab === 'pages' && rest !== undefined
      ? rest
      : inProject && tab === PROJECT_TABS.documents && rest !== undefined
        ? rest
        : ''
  const pageTitle: string | undefined = usePageQuery(decodeURIComponent(pageId)).data?.title
  const label = (key: string): string => t(key as 'shell.crumbs.home')

  if (inSpace) {
    const crumbs: BreadcrumbItem[] = [{ label: label('shell.crumbs.documents'), to: ROUTES.spaces }]
    if (documentSpace === undefined) {
      return crumbs
    }
    const root: string = spacePath(documentSpace.key)
    if (tab === 'pages') {
      crumbs.push({ label: documentSpace.name, to: root })
      if (pageTitle !== undefined) {
        crumbs.push({ label: pageTitle })
      }
    } else if (tab === 'parametres') {
      crumbs.push({ label: documentSpace.name, to: root })
      crumbs.push({
        label: label('shell.crumbs.settings'),
        ...(rest === undefined ? {} : { to: spaceSettingsPath(documentSpace.key) }),
      })
      if (rest !== undefined) {
        crumbs.push({
          label: label(
            rest === SPACE_SETTINGS.members
              ? 'shell.crumbs.spaceMembers'
              : 'shell.crumbs.spaceGeneral',
          ),
        })
      }
    } else {
      crumbs.push({ label: documentSpace.name })
    }

    return crumbs
  }

  if (pathname.startsWith(`${ROUTES.adminServiceAccounts}/`)) {
    return [
      { label: label('shell.crumbs.administration') },
      { label: label('shell.crumbs.serviceAccounts'), to: ROUTES.adminServiceAccounts },
      { label: label('shell.crumbs.serviceAccountDetail') },
    ]
  }

  if (!inProject) {
    return (CRUMB_KEYS[pathname] ?? []).map((key: string): BreadcrumbItem => ({
      label: label(key),
    }))
  }

  const crumbs: BreadcrumbItem[] = [{ label: label('shell.crumbs.projects'), to: ROUTES.projects }]
  if (project === undefined) {
    return crumbs
  }
  crumbs.push({ label: project.name, to: projectHomePath(project.id) })
  const tabKey: string | undefined = PROJECT_CRUMB_KEYS[tab ?? PROJECT_TABS.tickets]
  if (tabKey !== undefined) {
    crumbs.push({
      label: label(tabKey),
      to:
        tab === PROJECT_TABS.settings
          ? projectSettingsPath(project.id)
          : projectPath(project.id, tab ?? PROJECT_TABS.tickets),
    })
  }
  const sectionKey: string | undefined =
    tab === PROJECT_TABS.settings && rest !== undefined ? SETTINGS_CRUMB_KEYS[rest] : undefined
  if (sectionKey !== undefined) {
    crumbs.push({ label: label(sectionKey) })
  } else if (tab === PROJECT_TABS.tickets && rest !== undefined) {
    crumbs.push({ label: `${project.key}-${rest}` })
  } else if (tab === PROJECT_TABS.documents && pageTitle !== undefined) {
    crumbs[crumbs.length - 1] = {
      label: crumbs[crumbs.length - 1]?.label ?? '',
      to: projectDocumentsPath(project.id),
    }
    crumbs.push({ label: pageTitle })
  }
  const last: BreadcrumbItem | undefined = crumbs[crumbs.length - 1]
  if (last !== undefined) {
    crumbs[crumbs.length - 1] = { label: last.label }
  }

  return crumbs
}
