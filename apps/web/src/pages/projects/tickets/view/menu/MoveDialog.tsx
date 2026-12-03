// -- Imports bibliothèques --
import { useState, type ChangeEvent, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, type NavigateFunction } from 'react-router'

// -- Imports internes --
import { SelectField } from '@/components/ui/atoms/fields/SelectField'
import type { SelectOption } from '@/components/ui/atoms/types/select.types'
import { LoadingState } from '@/components/ui/molecules/feedback/LoadingState'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useMoveIssue, useMovePreview } from '@/hooks/issues/useIssueActions'
import { useProjectsQuery } from '@/hooks/projects/useProjectQueries'
import { TicketError } from '@/pages/projects/tickets/shared/TicketError'
import { MoveMapping } from '@/pages/projects/tickets/view/menu/MoveMapping'
import type {
  MoveFormState,
  TicketDialogProps,
} from '@/pages/projects/tickets/view/menu/menu.types'
import { ticketPath } from '@/router/constants'
import type { MoveChoice, MovedTicket, MoveResult } from '@/types/issues/actions.types'
import type { Project } from '@/types/projects/projects.types'

const EMPTY: MoveFormState = {
  targetProjectId: '',
  typeMap: {},
  statusMap: {},
  confirmDrops: false,
}

/**
 * « Déplacer vers un autre projet » : le projet de destination, puis la correspondance des types et des statuts que le
 * serveur calcule sans rien écrire. Rien ne change avant la confirmation ; les valeurs abandonnées demandent la leur.
 */
export const MoveDialog = ({ context, opened, onClose }: TicketDialogProps): ReactElement => {
  const { t } = useTranslation('tickets')
  const navigate: NavigateFunction = useNavigate()
  const { project, issue } = context
  const projects = useProjectsQuery('active')
  const [form, setForm] = useState<MoveFormState>(EMPTY)
  const choice: MoveChoice | null =
    form.targetProjectId === ''
      ? null
      : { targetProjectId: form.targetProjectId, typeMap: form.typeMap, statusMap: form.statusMap }
  const preview = useMovePreview(project.id, issue.number, choice)
  const move = useMoveIssue(project.id, issue.number)
  const plan = preview.data
  const targets: SelectOption[] = [
    { value: '', label: t('move.choose') },
    ...(projects.data ?? [])
      .filter(
        (candidate: Project): boolean =>
          candidate.id !== project.id && candidate.permissions.includes('issue.create'),
      )
      .map((candidate: Project): SelectOption => ({
        value: candidate.id,
        label: `${candidate.key} ${candidate.name}`,
      })),
  ]
  const dropped: boolean =
    plan?.tickets.some((ticket: MovedTicket): boolean => ticket.dropped.length > 0) === true
  const blocked: boolean =
    plan === undefined ||
    plan.unmapped ||
    plan.tickets.some((ticket: MovedTicket): boolean => ticket.missingRequired.length > 0) ||
    (dropped && !form.confirmDrops)

  const close = (): void => {
    move.reset()
    setForm(EMPTY)
    onClose()
  }

  return (
    <ConfirmDialog
      opened={opened}
      wide
      title={t('move.title', { key: issue.key })}
      confirmLabel={t('move.submit')}
      loading={move.isPending}
      confirmDisabled={blocked}
      onCancel={close}
      onConfirm={(): void => {
        if (choice === null) {
          return
        }
        // Pas de rappel de mutation : le ticket déplacé fait démonter cet écran avant la fin de la requête.
        void move
          .mutateAsync({ ...choice, version: issue.version, confirmDrops: form.confirmDrops })
          .then((result: MoveResult): void => {
            onClose()
            void navigate(ticketPath(result.issue.projectId, result.issue.number))
          })
          .catch((): void => undefined)
      }}
    >
      <p>{t('move.intro')}</p>
      <SelectField
        label={t('move.target')}
        options={targets}
        value={form.targetProjectId}
        onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
          setForm({ ...EMPTY, targetProjectId: event.currentTarget.value })
        }
      />
      {choice !== null && preview.isPending && (
        <LoadingState
          variant="inline"
          label={t('move.loading')}
        />
      )}
      {preview.isError && <TicketError error={preview.error} />}
      {plan !== undefined && (
        <MoveMapping
          plan={plan}
          form={form}
          onChange={setForm}
        />
      )}
      {move.isError && <TicketError error={move.error} />}
    </ConfirmDialog>
  )
}
