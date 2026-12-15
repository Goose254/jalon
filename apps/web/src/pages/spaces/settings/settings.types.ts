// -- Imports internes --
import type { GrantableRole, ProjectMember } from '@/types/projects/projects.types'
import type { SpaceView } from '@/types/spaces/spaces.types'

/** Propriétés du formulaire des réglages d'un espace */
export type SpaceSettingsFormProps = {
  space: SpaceView
}

/** Section de la zone des paramètres d'un espace autonome */
export type SpaceSettingsSection = {
  value: string
  labelKey: 'settings.nav.general' | 'settings.nav.members' | 'settings.nav.guests'
  /** Permission d'espace qui ouvre la section ; absente, tout lecteur la voit */
  permission?: 'space.settings.manage' | 'project.guests.manage'
  /** Section des invités : cachée tant que l'accès invité de l'instance est éteint */
  guestsOnly?: true
}

/** Propriétés de la boîte d'ajout d'un membre d'espace */
export type AddSpaceMemberDialogProps = {
  spaceId: string
  roles: readonly GrantableRole[] | null
  rolesFailed: boolean
  opened: boolean
  onClose: () => void
}

/** Propriétés de la confirmation de retrait d'un membre d'espace */
export type RemoveSpaceMemberDialogProps = {
  spaceId: string
  member: ProjectMember | null
  onClose: () => void
}
