// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { DangerButton } from '@/components/ui/atoms/buttons/DangerButton'
import { SecondaryButton } from '@/components/ui/atoms/buttons/SecondaryButton'
import { SelectionBar } from '@/components/ui/molecules/tables/SelectionBar'
import { BulkDialog } from '@/pages/projects/tickets/bulk/BulkDialog'
import type { BulkBarProps, BulkKind, BulkTarget } from '@/pages/projects/tickets/bulk/bulk.types'
import { BULK_KINDS } from '@/pages/projects/tickets/bulk/bulk.utils'
import { useBulkTarget } from '@/pages/projects/tickets/bulk/useBulkTarget'

/** Actions que la personne peut tenter : le serveur décide pour chaque ticket, ceci n'évite que les boutons inutiles. */
const offered = (kind: BulkKind, permissions: readonly string[], sprints: boolean): boolean =>
  kind === 'delete'
    ? permissions.includes('issue.delete')
    : kind === 'sprint'
      ? sprints && permissions.includes('sprint.manage')
      : true

/**
 * Barre d'une sélection de tickets : le nombre de tickets cochés, de quoi étendre la sélection (la page, tous les
 * résultats du filtre) et les actions en lot. Les boutons sont de vrais boutons : tout se fait au clavier.
 */
export const BulkBar = ({ project, scope, state, onDone }: BulkBarProps): ReactElement | null => {
  const { t } = useTranslation('tickets')
  // L'action ouverte garde la cible lue à l'ouverture : la liste se recharge pendant l'action, et la sélection avec elle.
  const [open, setOpen] = useState<{ kind: BulkKind; target: BulkTarget } | null>(null)
  const everything = useBulkTarget(project.id, state)
  const { selection } = state
  const { target } = everything
  const count: number = target?.ids.length ?? 0

  const dialog: ReactElement | null =
    open === null ? null : (
      <BulkDialog
        project={project}
        scope={scope}
        kind={open.kind}
        target={open.target}
        onClose={(): void => {
          setOpen(null)
          selection.clear()
          everything.reset()
          onDone()
        }}
      />
    )
  const shown: boolean = selection.count > 0 && target !== null

  // La fenêtre garde sa place dans l'arbre, barre visible ou non : son compte rendu survit au rechargement de la liste.
  return (
    <>
      {shown && (
        <SelectionBar
          label={t('bulk.region')}
          count={count}
          summary={t('bulk.selected', { count })}
          allOnPage={selection.allOnPage}
          selectPageLabel={t('bulk.selectPage')}
          onSelectPage={selection.togglePage}
          selectAllLabel={
            state.hasMore && !everything.everything
              ? everything.gathering
                ? t('bulk.gathering')
                : t('bulk.selectAll')
              : undefined
          }
          onSelectAll={everything.selectEverything}
          clearLabel={t('bulk.clear')}
          onClear={(): void => {
            selection.clear()
            everything.reset()
          }}
        >
          {BULK_KINDS.filter((candidate: BulkKind): boolean =>
            offered(candidate, project.permissions, project.sprintsEnabled),
          ).map((candidate: BulkKind): ReactElement =>
            candidate === 'delete' ? (
              <DangerButton
                key={candidate}
                size="sm"
                onClick={(): void => setOpen({ kind: candidate, target: target as BulkTarget })}
              >
                {t(`bulk.actions.${candidate}`)}
              </DangerButton>
            ) : (
              <SecondaryButton
                key={candidate}
                size="sm"
                onClick={(): void => setOpen({ kind: candidate, target: target as BulkTarget })}
              >
                {t(`bulk.actions.${candidate}`)}
              </SecondaryButton>
            ),
          )}
        </SelectionBar>
      )}
      {dialog}
    </>
  )
}
