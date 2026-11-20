// -- Imports bibliothèques --
import type { SettingsView } from '@jalon/shared'
import { useMutation, useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query'

// -- Imports internes --
import type { SettingsMutations } from '@/hooks/settings/types'
import { INSTANCE_QUERY_KEY } from '@/services/instance/instance.service'
import {
  clearMailSettings,
  clearSsoSettings,
  fetchSettings,
  saveGeneralSettings,
  saveMailSettings,
  saveSsoSettings,
  SETTINGS_QUERY_KEY,
  testMailSettings,
  testSsoSettings,
} from '@/services/settings/settings.service'

/** Paramètres de l'instance. */
export const useSettingsQuery = (): UseQueryResult<SettingsView, Error> =>
  useQuery<SettingsView, Error>({ queryKey: [...SETTINGS_QUERY_KEY], queryFn: fetchSettings })

/** Écritures et essais ; chaque écriture relit les paramètres, et le nom change aussi dans l'interface. */
export const useSettingsMutations = (): SettingsMutations => {
  const queryClient = useQueryClient()
  const settle = async (): Promise<void> => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: [...SETTINGS_QUERY_KEY] }),
      queryClient.invalidateQueries({ queryKey: [...INSTANCE_QUERY_KEY] }),
      queryClient.invalidateQueries({ queryKey: ['auth', 'methods'] }),
    ])
  }

  return {
    saveGeneral: useMutation({ mutationFn: saveGeneralSettings, onSuccess: settle }),
    saveMail: useMutation({ mutationFn: saveMailSettings, onSuccess: settle }),
    clearMail: useMutation({ mutationFn: clearMailSettings, onSuccess: settle }),
    testMail: useMutation({ mutationFn: testMailSettings }),
    saveSso: useMutation({ mutationFn: saveSsoSettings, onSuccess: settle }),
    clearSso: useMutation({ mutationFn: clearSsoSettings, onSuccess: settle }),
    testSso: useMutation({ mutationFn: testSsoSettings }),
  }
}
