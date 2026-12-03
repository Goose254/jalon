// -- Imports bibliothèques --
import type { AvatarPreset } from '@jalon/shared'
import {
  useMutation,
  useQueryClient,
  type QueryClient,
  type UseMutationResult,
} from '@tanstack/react-query'

// -- Imports internes --
import { ACCOUNT_KEYS } from '@/services/account/accountKeys'
import {
  chooseAvatarPreset,
  clearAvatar,
  uploadAvatarImage,
} from '@/services/account/avatar.service'
import { SESSION_QUERY_KEY } from '@/services/auth/session.service'

/** Le profil et la session portent l'avatar que la page et la coque affichent : les deux sont relus après chaque écriture. */
const refresh = async (client: QueryClient): Promise<void> => {
  await Promise.all([
    client.invalidateQueries({ queryKey: ACCOUNT_KEYS.profile }),
    client.invalidateQueries({ queryKey: SESSION_QUERY_KEY }),
  ])
}

/** Choisit une image intégrée. */
export const useChooseAvatarPreset = (): UseMutationResult<void, Error, AvatarPreset> => {
  const client: QueryClient = useQueryClient()

  return useMutation<void, Error, AvatarPreset>({
    mutationFn: chooseAvatarPreset,
    onSuccess: (): Promise<void> => refresh(client),
  })
}

/** Dépose une image. */
export const useUploadAvatarImage = (): UseMutationResult<void, Error, Blob> => {
  const client: QueryClient = useQueryClient()

  return useMutation<void, Error, Blob>({
    mutationFn: uploadAvatarImage,
    onSuccess: (): Promise<void> => refresh(client),
  })
}

/** Revient aux initiales. */
export const useClearAvatar = (): UseMutationResult<void, Error, void> => {
  const client: QueryClient = useQueryClient()

  return useMutation<void, Error, void>({
    mutationFn: clearAvatar,
    onSuccess: (): Promise<void> => refresh(client),
  })
}
