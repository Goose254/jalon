// -- Imports internes --
import type { VersionMutations } from '@/hooks/spaces/usePageMutations'
import type { PageAccess } from '@/pages/spaces/page/page.types'
import type { PageView, VersionSummary } from '@/types/spaces/spaces.types'

/** Propriétés de la section de l'historique */
export type HistorySectionProps = {
  page: PageView
  access: PageAccess
  onRestored: () => void
}

/** Propriétés d'une ligne de l'historique */
export type VersionRowProps = {
  version: VersionSummary
  canEdit: boolean
  onPreview: (version: VersionSummary) => void
  onLabel: (version: VersionSummary) => void
  onRestore: (version: VersionSummary) => void
}

/** Propriétés de l'aperçu d'une version */
export type VersionPreviewProps = {
  pageId: string
  version: VersionSummary | null
  canEdit: boolean
  onClose: () => void
  onRestore: (version: VersionSummary) => void
}

/** Propriétés de la boîte d'enregistrement d'une version */
export type SaveVersionDialogProps = {
  pageId: string
  mutations: VersionMutations
  opened: boolean
  onClose: () => void
}

/** Propriétés de la boîte de libellé d'une version */
export type LabelVersionDialogProps = {
  version: VersionSummary | null
  mutations: VersionMutations
  onClose: () => void
}

/** Propriétés de la boîte de restauration d'une version */
export type RestoreVersionDialogProps = {
  version: VersionSummary | null
  mutations: VersionMutations
  onClose: () => void
  onRestored: () => void
}
