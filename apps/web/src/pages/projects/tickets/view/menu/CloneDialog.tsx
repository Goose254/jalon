// -- Imports bibliothèques --
import { useState, type ChangeEvent, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, type NavigateFunction } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import { CheckField } from '@/components/ui/atoms/fields/CheckField'
import { TextField } from '@/components/ui/atoms/fields/TextField'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useCloneIssue } from '@/hooks/issues/useIssueActions'
import { TicketError } from '@/pages/projects/tickets/shared/TicketError'
import { CLONE_DEFAULTS, CLONE_OPTIONS } from '@/pages/projects/tickets/view/menu/clone.constants'
import type { TicketDialogProps } from '@/pages/projects/tickets/view/menu/menu.types'
import { ticketPath } from '@/router/constants'
import type { CloneResult, CopyOptions } from '@/types/issues/actions.types'

/**
 * « Dupliquer » : le titre de la copie et ce qu'elle reprend en plus de la description, des champs et de la priorité.
 * Les commentaires et l'historique ne sont jamais copiés. La copie naît par la création ordinaire et s'ouvre ensuite.
 */
export const CloneDialog = ({ context, opened, onClose }: TicketDialogProps): ReactElement => {
  const { t } = useTranslation('tickets')
  const navigate: NavigateFunction = useNavigate()
  const { project, issue } = context
  const clone = useCloneIssue(project.id, issue.number)
  const [title, setTitle] = useState<string>(t('clone.prefix', { title: issue.title }))
  const [copy, setCopy] = useState<CopyOptions>(CLONE_DEFAULTS)
  const allowed = (option: keyof CopyOptions): boolean =>
    (option !== 'sprint' || project.permissions.includes('sprint.manage')) &&
    (option !== 'attachments' || project.permissions.includes('issue.attach')) &&
    (option !== 'epic' || !issue.type.isSubtask)

  const close = (): void => {
    clone.reset()
    onClose()
  }

  return (
    <ConfirmDialog
      opened={opened}
      wide
      title={t('clone.title', { key: issue.key })}
      confirmLabel={t('clone.submit')}
      loading={clone.isPending}
      confirmDisabled={title.trim() === ''}
      onCancel={close}
      onConfirm={(): void =>
        clone.mutate(
          { title: title.trim(), copy },
          {
            onSuccess: (result: CloneResult): void => {
              onClose()
              void navigate(ticketPath(project.id, result.issue.number))
            },
          },
        )
      }
    >
      <TextField
        label={t('clone.titleLabel')}
        autoComplete="off"
        data-autofocus
        value={title}
        onChange={(event: ChangeEvent<HTMLInputElement>): void =>
          setTitle(event.currentTarget.value)
        }
      />
      <p>{t('clone.always')}</p>
      <Box
        component="fieldset"
        aria-label={t('clone.options')}
      >
        {CLONE_OPTIONS.filter(allowed).map((option: keyof CopyOptions): ReactElement => (
          <CheckField
            key={option}
            label={t(`clone.copy.${option}`)}
            checked={copy[option]}
            onChange={(checked: boolean): void => setCopy({ ...copy, [option]: checked })}
          />
        ))}
      </Box>
      {clone.isError && <TicketError error={clone.error} />}
    </ConfirmDialog>
  )
}
