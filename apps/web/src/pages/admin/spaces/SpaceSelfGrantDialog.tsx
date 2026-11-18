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
import { useSpaceSelfGrant } from '@/hooks/spaces/useSpaceMutations'
import classes from '@/pages/admin/projects/Projects.module.css'
import { AccessError } from '@/pages/admin/shared/AccessError'
import {
  DEFAULT_SPACE_SELF_GRANT_ROLE,
  SPACE_SELF_GRANT_ROLES,
} from '@/pages/admin/spaces/spaces.constants'
import type { SpaceSelfGrantDialogProps } from '@/pages/admin/spaces/spaces.types'
import { spacePath } from '@/router/constants'
import { conflictReasonOf } from '@/services/admin/authzFailure.utils'
import { roleLabel } from '@/utils/roleLabels'

const roleOption = (slug: SystemRoleSlug): SelectOption => ({
  value: slug,
  label: roleLabel({ slug, name: slug, isSystem: true }),
})

/**
 * « M'accorder l'accès » à un espace autonome : le choix d'un rôle d'espace, l'avertissement que l'accord est
 * journalisé et vu des administrateurs de l'espace, puis, une fois accordé, le lien vers l'espace.
 */
export const SpaceSelfGrantDialog = ({
  space,
  onClose,
}: SpaceSelfGrantDialogProps): ReactElement => {
  const { t } = useTranslation('spaces')
  const selfGrant = useSpaceSelfGrant()
  const [role, setRole] = useState<string>(DEFAULT_SPACE_SELF_GRANT_ROLE)
  const granted: boolean = selfGrant.isSuccess
  const alreadyHeld: boolean = conflictReasonOf(selfGrant.error) === 'already_granted'
  const spaceLink: ReactElement | null =
    space !== null && (granted || alreadyHeld) ? (
      <Link
        className={classes['link']}
        to={spacePath(space.key)}
      >
        {t('admin.spaces.grant.openSpace', { key: space.key })}
      </Link>
    ) : null

  const close = (): void => {
    selfGrant.reset()
    setRole(DEFAULT_SPACE_SELF_GRANT_ROLE)
    onClose()
  }

  return (
    <ConfirmDialog
      opened={space !== null}
      title={t('admin.spaces.grant.title', { key: space?.key ?? '' })}
      confirmLabel={t('admin.spaces.grant.confirm')}
      cancelLabel={granted ? t('admin.spaces.grant.close') : undefined}
      hideConfirm={granted}
      loading={selfGrant.isPending}
      onConfirm={(): void => {
        if (space !== null) {
          selfGrant.mutate({ spaceId: space.id, role })
        }
      }}
      onCancel={close}
    >
      {granted ? (
        <InlineAlert tone="ok">
          {t('admin.spaces.grant.done', {
            role: roleLabel({ slug: role, name: role, isSystem: true }),
            name: space?.name ?? '',
          })}
        </InlineAlert>
      ) : (
        <>
          <p className={classes['lead']}>
            {t('admin.spaces.grant.lead', { name: space?.name ?? '' })}
          </p>
          <SelectField
            label={t('admin.spaces.grant.role')}
            value={role}
            options={SPACE_SELF_GRANT_ROLES.map(roleOption)}
            onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
              setRole(event.currentTarget.value)
            }
          />
          <InlineAlert tone="warn">{t('admin.spaces.grant.audit')}</InlineAlert>
        </>
      )}
      {selfGrant.error && (
        <AccessError
          error={selfGrant.error}
          forbidden={t('admin.spaces.grant.forbidden')}
        />
      )}
      {spaceLink}
    </ConfirmDialog>
  )
}
