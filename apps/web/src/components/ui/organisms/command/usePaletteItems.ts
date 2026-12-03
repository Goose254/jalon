// -- Imports bibliothèques --
import { useTranslation } from 'react-i18next'
import { useMatch, useNavigate, type NavigateFunction } from 'react-router'
import { parseIssueKey } from '@jalon/shared'
import { useComputedColorScheme, useMantineColorScheme } from '@mantine/core'
import { useDebouncedValue } from '@mantine/hooks'
import { useQuery } from '@tanstack/react-query'

// -- Imports internes --
import { arrange, matches } from '@/components/ui/organisms/command/palette.utils'
import { usePaletteTicketActions } from '@/components/ui/organisms/command/usePaletteActions'
import {
  ADMIN_NAV,
  WORKSPACE_NAV,
} from '@/components/ui/organisms/layouts/constants/shell.constants'
import type { PaletteItem, PaletteMode } from '@/components/ui/organisms/types/command.types'
import type { NavEntry } from '@/components/ui/organisms/types/layout.types'
import { useRecentsQuery } from '@/hooks/overview/useHomeQueries'
import { useProjectsQuery } from '@/hooks/projects/useProjectQueries'
import { useSearchQuery } from '@/hooks/search/useSearchQuery'
import { usePermissions } from '@/hooks/usePermissions'
import { useSession } from '@/hooks/useSession'
import { projectPath, ROUTES, spacePagePath, ticketPath, ticketShortPath } from '@/router/constants'
import { ISSUE_KEYS } from '@/services/issues/issueKeys'
import { fetchTransitions } from '@/services/issues/issues.service'
import type { Transition } from '@/types/issues/issues.types'
import type { HomeRecent } from '@/types/overview/home.types'
import type { Project } from '@/types/projects/projects.types'
import type { SearchHit } from '@/types/search/search.types'

/** Délai entre la dernière frappe et la recherche, en millisecondes. */
const SEARCH_DELAY_MS: number = 250

/** Projets proposés sans saisie, pour ne pas noyer les consultations récentes. */
const PROJECTS_SHOWN: number = 6

/** Résultats de la recherche montrés au plus. */
const HITS_SHOWN: number = 8

/** Ouvre le formulaire de création de l'onglet des tickets du projet. */
export const createTicketPath = (projectId: string): string => `${projectPath(projectId)}?creer=1`

type Result = { items: PaletteItem[]; loading: boolean }

/**
 * Les résultats de la palette pour une saisie : sections, projets, consultations récentes, actions du contexte (le
 * projet ou le ticket ouvert) et résultats de la recherche. Les trois premières familles se filtrent sur place, la
 * recherche part après un court délai. `onMode` fait changer la palette de mode (choisir un projet, un statut).
 */
export const usePaletteItems = (
  query: string,
  mode: PaletteMode,
  onMode: (mode: PaletteMode) => void,
  onClose: () => void,
): Result => {
  const { t } = useTranslation()
  const { t: tOverview } = useTranslation('overview')
  const navigate: NavigateFunction = useNavigate()
  const session = useSession().data
  const { hasInstancePermission } = usePermissions()
  const { setColorScheme } = useMantineColorScheme()
  const scheme = useComputedColorScheme('light')
  const projectMatch = useMatch(`${ROUTES.project}/*`)
  const ticketMatch = useMatch(ROUTES.projectTicket)
  const ticket: { projectId: string; number: number } | null =
    ticketMatch?.params.projectId !== undefined && Number(ticketMatch.params.number) > 0
      ? { projectId: ticketMatch.params.projectId, number: Number(ticketMatch.params.number) }
      : null
  const projects = useProjectsQuery('active')
  const recents = useRecentsQuery(mode === 'all')
  const ticketActions = usePaletteTicketActions()
  const [debounced] = useDebouncedValue<string>(query, SEARCH_DELAY_MS)
  const hits = useSearchQuery(mode === 'all' ? debounced : '', [])
  const transitions = useQuery<Transition[], Error>({
    queryKey: ISSUE_KEYS.transitions(ticket?.projectId ?? '', ticket?.number ?? 0),
    queryFn: (): Promise<Transition[]> =>
      fetchTransitions(ticket?.projectId ?? '', ticket?.number ?? 0),
    enabled: mode === 'status' && ticket !== null,
  })

  const go = (path: string): void => {
    onClose()
    void navigate(path)
  }
  // Un refus du serveur (version périmée, transition fermée) laisse l'écran tel quel : la palette se referme dans les deux cas.
  const attempt = (work: Promise<void>): void => {
    void work.then(onClose, onClose)
  }
  const creatable: Project[] = (projects.data ?? []).filter(
    (project: Project): boolean =>
      project.archivedAt === null && project.permissions.includes('issue.create'),
  )
  const projectId: string | null = projectMatch?.params.projectId ?? null

  if (mode === 'create') {
    const choices: PaletteItem[] = creatable.map((project: Project): PaletteItem => ({
      id: `create:${project.id}`,
      group: 'choice',
      label: project.name,
      hint: project.key,
      icon: 'folder',
      keywords: project.key,
      run: (): void => go(createTicketPath(project.id)),
    }))

    return {
      items: choices.filter((item: PaletteItem): boolean => matches(item, query)),
      loading: projects.isPending,
    }
  }
  if (mode === 'status' && ticket !== null) {
    const choices: PaletteItem[] = (transitions.data ?? []).map(
      (transition: Transition): PaletteItem => ({
        id: `status:${transition.id}`,
        group: 'choice',
        label: transition.toStatus.name,
        hint: transition.name,
        icon: 'check',
        run: (): void =>
          attempt(ticketActions.moveTo(ticket.projectId, ticket.number, transition.id)),
      }),
    )

    return {
      items: choices.filter((item: PaletteItem): boolean => matches(item, query)),
      loading: transitions.isPending,
    }
  }

  const actions: PaletteItem[] = [
    {
      id: 'action:create',
      group: 'action',
      label: tOverview('palette.actions.create'),
      hint: 'c',
      icon: 'plus',
      keywords: tOverview('palette.keywords.create'),
      run: (): boolean | void => {
        if (
          projectId !== null &&
          creatable.some((project: Project): boolean => project.id === projectId)
        ) {
          go(createTicketPath(projectId))

          return
        }
        if (creatable.length === 1 && creatable[0] !== undefined) {
          go(createTicketPath(creatable[0].id))

          return
        }

        // Plusieurs projets possibles : la palette passe au choix du projet.
        onMode('create')

        return false
      },
    },
    {
      id: 'action:theme',
      group: 'action',
      label: tOverview('palette.actions.theme'),
      icon: scheme === 'dark' ? 'sun' : 'moon',
      keywords: tOverview('palette.keywords.theme'),
      run: (): void => {
        setColorScheme(scheme === 'dark' ? 'light' : 'dark')
        onClose()
      },
    },
    {
      id: 'action:profile',
      group: 'action',
      label: tOverview('palette.actions.profile'),
      icon: 'user',
      keywords: tOverview('palette.keywords.profile'),
      run: (): void => go(ROUTES.accountProfile),
    },
    ...(ticket !== null && session !== undefined
      ? [
          {
            id: 'action:assign',
            group: 'action',
            label: tOverview('palette.actions.assignToMe'),
            icon: 'user',
            keywords: tOverview('palette.keywords.assign'),
            run: (): void =>
              attempt(ticketActions.assignToMe(ticket.projectId, ticket.number, session.id)),
          } satisfies PaletteItem,
          {
            id: 'action:status',
            group: 'action',
            label: tOverview('palette.actions.changeStatus'),
            icon: 'check',
            keywords: tOverview('palette.keywords.status'),
            run: (): boolean => {
              onMode('status')

              return false
            },
          } satisfies PaletteItem,
        ]
      : []),
  ]
  const entries = (list: readonly NavEntry[]): PaletteItem[] =>
    list
      .filter((entry: NavEntry): boolean => entry.to !== undefined)
      .map((entry: NavEntry): PaletteItem => ({
        id: `section:${entry.labelKey}`,
        group: 'section',
        label: t(entry.labelKey),
        icon: entry.icon,
        run: (): void => go(entry.to ?? ROUTES.dashboard),
      }))
  const sections: PaletteItem[] = [
    ...entries(WORKSPACE_NAV),
    ...entries(
      ADMIN_NAV.filter(
        (entry: NavEntry): boolean =>
          entry.permission === undefined || hasInstancePermission(entry.permission),
      ),
    ),
  ]
  const projectItems: PaletteItem[] = (projects.data ?? []).map(
    (project: Project): PaletteItem => ({
      id: `project:${project.id}`,
      group: 'project',
      label: project.name,
      hint: project.key,
      icon: 'folder',
      keywords: project.key,
      run: (): void => go(projectPath(project.id)),
    }),
  )
  const recentItems: PaletteItem[] = (recents.data ?? []).map((recent: HomeRecent): PaletteItem =>
    recent.kind === 'issue'
      ? {
          id: `recent:issue:${recent.id}`,
          group: 'recent',
          label: `${recent.key} ${recent.title}`,
          hint: recent.status.name,
          icon: 'clock',
          run: (): void => go(ticketPath(recent.projectId, recent.number)),
        }
      : {
          id: `recent:page:${recent.id}`,
          group: 'recent',
          label: recent.title,
          hint: recent.spaceKey,
          icon: 'doc',
          run: (): void => go(spacePagePath(recent.spaceKey, recent.id)),
        },
  )
  const typed: string = query.trim()
  const asKey: string = typed.toUpperCase()
  const keyItem: PaletteItem[] =
    parseIssueKey(asKey) === null
      ? []
      : [
          {
            id: `key:${asKey}`,
            group: 'action',
            label: tOverview('palette.openKey', { key: asKey }),
            icon: 'search',
            run: (): void => go(ticketShortPath(asKey)),
          },
        ]
  const found: PaletteItem[] =
    typed.length < 2
      ? []
      : (hits.data ?? []).slice(0, HITS_SHOWN).map((hit: SearchHit): PaletteItem =>
          hit.kind === 'issue'
            ? {
                id: `hit:issue:${hit.key}`,
                group: 'ticket',
                label: `${hit.key} ${hit.title}`,
                hint: hit.status.name,
                icon: 'check',
                run: (): void => go(ticketPath(hit.projectId, hit.number)),
              }
            : {
                id: `hit:page:${hit.id}`,
                group: 'page',
                label: hit.title,
                hint: hit.spaceKey,
                icon: 'doc',
                run: (): void => go(spacePagePath(hit.spaceKey, hit.id)),
              },
        )
  const local: PaletteItem[] = [
    ...recentItems,
    ...actions,
    ...sections,
    ...(typed === '' ? projectItems.slice(0, PROJECTS_SHOWN) : projectItems),
  ]

  return {
    items: arrange([
      ...keyItem,
      ...(typed === ''
        ? local
        : local.filter((item: PaletteItem): boolean => matches(item, typed))),
      ...found,
    ]),
    loading: typed.length >= 2 && (hits.isFetching || debounced !== query),
  }
}
