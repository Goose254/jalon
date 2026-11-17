// -- Imports bibliothèques --
import { useMemo, useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import { SectionTitle } from '@/components/ui/atoms/typography/SectionTitle'
import { SidePanel } from '@/components/ui/organisms/overlays/SidePanel'
import { usePermissionAreasQuery } from '@/hooks/admin/useRoles'
import { DiscardDialog } from '@/pages/admin/roles/DiscardDialog'
import { RoleEditorBody } from '@/pages/admin/roles/RoleEditorBody'
import classes from '@/pages/admin/roles/Roles.module.css'
import type { RoleDraft, RoleEditorPanelProps } from '@/pages/admin/roles/roles.types'
import { areasForScope } from '@/pages/admin/roles/roles.utils'
import { useRoleDraft } from '@/pages/admin/roles/useRoleDraft'
import type { PermissionArea, PermissionEntry } from '@/types/admin/authz.types'
import { roleLabel } from '@/utils/roleLabels'

/**
 * Panneau d'édition d'un rôle : le brouillon vit ici pour garder la fermeture. Fermer avec des changements
 * en attente demande confirmation, que ce soit par Échap, le fond ou le bouton de fermeture.
 */
export const RoleEditorPanel = ({
  role,
  onClose,
  onDuplicate,
}: RoleEditorPanelProps): ReactElement => {
  const { t } = useTranslation('admin')
  const catalogue = usePermissionAreasQuery()
  const [confirming, setConfirming] = useState<boolean>(false)
  const areas: PermissionArea[] = useMemo(
    (): PermissionArea[] => (role === null ? [] : areasForScope(catalogue.data ?? [], role.scope)),
    [catalogue.data, role],
  )
  const order: string[] = useMemo(
    (): string[] =>
      areas.flatMap((area: PermissionArea): string[] =>
        area.keys.map((entry: PermissionEntry): string => entry.key),
      ),
    [areas],
  )
  const draft: RoleDraft = useRoleDraft(role, order)

  // La boîte s'ouvre après l'événement : la même touche Échap la refermerait aussitôt.
  const requestClose = (): void => {
    if (draft.dirty) {
      window.setTimeout((): void => setConfirming(true), 0)
    } else {
      onClose()
    }
  }
  const discard = (): void => {
    setConfirming(false)
    draft.reset()
    onClose()
  }

  return (
    <>
      <SidePanel
        opened={role !== null}
        onClose={requestClose}
        title={t('roleEditor.label')}
        header={
          role && (
            <Box>
              <SectionTitle level={2}>{roleLabel(role)}</SectionTitle>
              <Box className={classes['headBadges']}>
                {role.isSystem && <StatusBadge tone="outline">{t('roles.system')}</StatusBadge>}
                <StatusBadge tone="neutral">{t(`roles.scope.${role.scope}`)}</StatusBadge>
                <span>{t('roles.table.grantCount', { count: role.grantCount })}</span>
              </Box>
            </Box>
          )
        }
      >
        {role && (
          <RoleEditorBody
            key={role.id}
            role={role}
            draft={draft}
            catalogue={catalogue}
            areas={areas}
            onDuplicate={onDuplicate}
            onDeleted={onClose}
          />
        )}
      </SidePanel>
      <DiscardDialog
        opened={confirming}
        onDiscard={discard}
        onKeep={(): void => setConfirming(false)}
      />
    </>
  )
}
