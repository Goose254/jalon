// -- Imports bibliothèques --
import type { AvatarPreset } from '@jalon/shared'

// -- Imports internes --
import { apiClient } from '@/services/api/client'

/** Choisit une image intégrée ; l'image déposée éventuelle est effacée. */
export const chooseAvatarPreset = async (preset: AvatarPreset): Promise<void> => {
  await apiClient.put<unknown>('/account/avatar', { preset })
}

/** Dépose l'image rognée et réduite par le navigateur ; le serveur la contrôle et la range sans la transformer. */
export const uploadAvatarImage = async (image: Blob): Promise<void> => {
  await apiClient.put<unknown>('/account/avatar/image', image, {
    headers: { 'Content-Type': 'application/octet-stream' },
  })
}

/** Revient aux initiales ; l'image déposée éventuelle est effacée. */
export const clearAvatar = async (): Promise<void> => {
  await apiClient.delete<unknown>('/account/avatar')
}
