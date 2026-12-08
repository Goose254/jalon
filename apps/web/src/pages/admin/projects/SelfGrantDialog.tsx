// -- Imports bibliothèques --
import { useState, type ChangeEvent, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import type { SystemRoleSlug } from '@jalon/shared'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { SelectField } from '@/components/ui/atoms/fields/SelectField'
import type { SelectOption } from '@/components/ui/atoms/types/select.types'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useSelfGrant } from '@/hooks/admin/useAdminProjects'
import classes from '@/pages/admin/projects/Projects.module.css'
import {
  DEFAULT_SELF_GRANT_ROLE,
  SELF_GRANT_ROLES,
} from '@/pages/admin/projects/projects.constants'
import type { SelfGrantDialogProps } from '@/pages/admin/projects/projects.types'
import { AccessError } from '@/pages/admin/shared/AccessError'
import { projectHomePath } from '@/router/constants'
import { conflictReasonOf } from '@/services/admin/authzFailure.utils'
import { roleLabel } from '@/utils/roleLabels'

const roleOption = (slug: SystemRoleSlug): SelectOption => ({
  value: slug,
  label: roleLabel({ slug, name: slug, isSystem: true }),
})

/**
 * « M'accorder l'accès » : le choix d'un rôle de projet, l'avertissement que l'accord est journalisé et vu des
 * administrateurs du projet, puis, une fois accordé, le lien vers le projet. Le serveur reste juge du refus.
 */
export const SelfGrantDialog = ({ project, onClose }: SelfGrantDialogProps): ReactElement => {
  const { t } = useTranslation('admin')
  const selfGrant = useSelfGrant()
  const [role, setRole] = useState<string>(DEFAULT_SELF_GRANT_ROLE)
  const granted: boolean = selfGrant.isSuccess
  // Un accès déjà tenu reste un accès : le lien du projet est proposé aussi.
  const alreadyHeld: boolean = conflictReasonOf(selfGrant.error) === 'already_granted'
  const projectLink: ReactElement | null =
    project !== null && (granted || alreadyHeld) ? (
      <Link
        className={classes['link']}
        to={projectHomePath(project.id)}
      >
        {t('adminProjects.grant.openProject', { key: project.key })}
      </Link>
    ) : null

  const close = (): void => {
    selfGrant.reset()
    setRole(DEFAULT_SELF_GRANT_ROLE)
    onClose()
  }

  return (
    <ConfirmDialog
      opened={project !== null}
      title={t('adminProjects.grant.title', { key: project?.key ?? '' })}
      confirmLabel={t('adminProjects.grant.confirm')}
      cancelLabel={granted ? t('adminProjects.grant.close') : undefined}
      hideConfirm={granted}
      loading={selfGrant.isPending}
      onConfirm={(): void => {
        if (project !== null) {
          selfGrant.mutate({ projectId: project.id, role })
        }
      }}
      onCancel={close}
    >
      {granted ? (
        <InlineAlert tone="ok">
          {t('adminProjects.grant.done', {
            role: roleLabel({ slug: role, name: role, isSystem: true }),
            name: project?.name ?? '',
          })}
        </InlineAlert>
      ) : (
        <>
          <p className={classes['lead']}>
            {t('adminProjects.grant.lead', { name: project?.name ?? '' })}
          </p>
          <SelectField
            label={t('adminProjects.grant.role')}
            value={role}
            options={SELF_GRANT_ROLES.map(roleOption)}
            onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
              setRole(event.currentTarget.value)
            }
          />
          <InlineAlert tone="warn">{t('adminProjects.grant.audit')}</InlineAlert>
        </>
      )}
      {selfGrant.error && (
        <AccessError
          error={selfGrant.error}
          forbidden={t('adminProjects.grant.forbidden')}
        />
      )}
      {projectLink}
    </ConfirmDialog>
  )
}
