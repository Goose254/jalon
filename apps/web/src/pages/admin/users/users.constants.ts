// -- Imports internes --
import type { StatusTone } from '@/components/ui/atoms/types/feedback.types'
import type { UserStatus } from '@/types/admin/users.types'

/** Ton de la pastille de chaque statut de compte. */
export const STATUS_TONE: Record<UserStatus, StatusTone> = {
  active: 'ok',
  invited: 'info',
  deactivated: 'neutral',
}
