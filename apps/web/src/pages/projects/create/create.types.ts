// -- Imports internes --
import type { DirectoryUser } from '@/types/directory/directory.types'

/** Propriétés de la boîte de création d'un projet */
export type CreateProjectDialogProps = {
  opened: boolean
  onClose: () => void
}

/** Champs en erreur du formulaire de création */
export type CreateFieldErrors = {
  name?: string
  key?: string
  lead?: string
}

/** État et actions du formulaire de création */
export type CreateProjectForm = {
  name: string
  key: string
  category: string
  description: string
  lead: DirectoryUser | null
  /** Erreurs affichées sous les champs */
  fieldErrors: CreateFieldErrors
  /** Erreur générale, sous les champs */
  problem: string | null
  pending: boolean
  setName: (value: string) => void
  setKey: (value: string) => void
  setCategory: (value: string) => void
  setDescription: (value: string) => void
  setLead: (value: DirectoryUser | null) => void
  /** Valide et envoie ; à la réussite, remet le formulaire à zéro puis appelle `onCreated` */
  submit: () => void
  /** Remet le formulaire à son état initial */
  reset: () => void
}
