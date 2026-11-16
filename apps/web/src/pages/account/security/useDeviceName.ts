// -- Imports bibliothèques --
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import type { DeviceDescription } from '@/types/shared/device.types'
import { describeUserAgent } from '@/utils/userAgent.utils'

/** Nom d'appareil en mots simples, tiré d'un agent utilisateur : « Firefox, Windows ». */
export const useDeviceName = (): ((userAgent: string | null) => string) => {
  const { t } = useTranslation('account')

  return (userAgent: string | null): string => {
    const device: DeviceDescription = describeUserAgent(userAgent)
    if (device.browser && device.system) {
      return t('sessions.deviceName', { browser: device.browser, system: device.system })
    }

    return device.browser ?? device.system ?? t('sessions.unknownDevice')
  }
}
