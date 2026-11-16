// -- Imports internes --
import type { IconName } from '@/components/ui/atoms/types/icon.types'
import type { SecuritySummary } from '@/types/account/security.types'
import type { DeviceDescription } from '@/types/shared/device.types'
import { describeUserAgent } from '@/utils/userAgent.utils'

/** Systèmes d'appareils de poche, dessinés par l'icône du téléphone. */
const HANDHELD_SYSTEMS: readonly string[] = ['iPhone', 'Android']

/** Une date relative qui est déjà une date courte (« 13 nov. 2026 ») se lit avec « le ». */
const SHORT_DATE_END: RegExp = /\d{4}$/

/** Icône de l'appareil d'une session : téléphone pour un appareil de poche, ordinateur sinon. */
export const deviceIcon = (userAgent: string | null): IconName => {
  const device: DeviceDescription = describeUserAgent(userAgent)

  return device.system !== null && HANDHELD_SYSTEMS.includes(device.system) ? 'phone' : 'laptop'
}

/** Détermine si une date relative est en fait une date courte. */
export const isShortDate = (relative: string): boolean => SHORT_DATE_END.test(relative)

/** Détermine si l'application d'authentification est la seule seconde vérification du compte. */
export const isLastTotp = (summary: SecuritySummary): boolean =>
  summary.totpEnrolled && summary.passkeyCount === 0

/** Détermine si les clés d'accès du compte se réduisent à une seule, sans application d'authentification. */
export const isLastPasskey = (summary: SecuritySummary): boolean =>
  !summary.totpEnrolled && summary.passkeyCount <= 1
