// -- Imports bibliothèques --
import type { UseMutationResult } from '@tanstack/react-query'

// -- Imports internes --
import type {
  IssueTemplate,
  TemplateDefaultInput,
  TemplateInput,
  UpdateTemplateInput,
} from '@/types/templates/templates.types'

/** Mutations disponibles sur les modèles de ticket d'un projet */
export type TemplateMutations = {
  create: UseMutationResult<IssueTemplate, Error, TemplateInput>
  update: UseMutationResult<IssueTemplate, Error, UpdateTemplateInput>
  setDefault: UseMutationResult<IssueTemplate, Error, TemplateDefaultInput>
  order: UseMutationResult<IssueTemplate[], Error, string[]>
  remove: UseMutationResult<void, Error, string>
}
