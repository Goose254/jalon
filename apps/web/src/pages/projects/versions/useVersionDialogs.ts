// -- Imports internes --
import { useDialogTarget } from '@/pages/projects/settings/shared/useDialogTarget'
import type { VersionDialogState } from '@/pages/projects/versions/versions.types'
import type { Version } from '@/types/releases/releases.types'

/** Les quatre boîtes de dialogue ouvertes sur une version : chacune garde sa dernière version visée pour rendre le focus. */
export const useVersionDialogs = (): VersionDialogState => ({
  form: useDialogTarget<Version>(),
  release: useDialogTarget<Version>(),
  archive: useDialogTarget<Version>(),
  remove: useDialogTarget<Version>(),
})
