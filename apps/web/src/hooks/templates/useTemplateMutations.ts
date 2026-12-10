// -- Imports bibliothèques --
import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query'

// -- Imports internes --
import type { TemplateMutations } from '@/hooks/templates/types'
import { TEMPLATE_KEYS } from '@/services/templates/templateKeys'
import {
  createTemplate,
  deleteTemplate,
  orderTemplates,
  setTemplateDefault,
  updateTemplate,
} from '@/services/templates/templates.service'
import type {
  IssueTemplate,
  TemplateDefaultInput,
  TemplateInput,
  UpdateTemplateInput,
} from '@/types/templates/templates.types'

/** Mutation sur les modèles : aucune mise à jour optimiste, la liste est rechargée quand le serveur a répondu. */
const useTemplateMutation = <Result, Variables>(
  projectId: string,
  action: (variables: Variables) => Promise<Result>,
): UseMutationResult<Result, Error, Variables> => {
  const queryClient = useQueryClient()

  return useMutation<Result, Error, Variables>({
    mutationFn: action,
    onSettled: async (): Promise<void> => {
      await queryClient.invalidateQueries({ queryKey: TEMPLATE_KEYS.root(projectId) })
    },
  })
}

/** Création, modification, défaut par type, ordre et suppression des modèles. */
export const useTemplateMutations = (projectId: string): TemplateMutations => ({
  create: useTemplateMutation(projectId, (input: TemplateInput): Promise<IssueTemplate> =>
    createTemplate(projectId, input),
  ),
  update: useTemplateMutation(projectId, (input: UpdateTemplateInput): Promise<IssueTemplate> =>
    updateTemplate(projectId, input),
  ),
  setDefault: useTemplateMutation(
    projectId,
    (input: TemplateDefaultInput): Promise<IssueTemplate> => setTemplateDefault(projectId, input),
  ),
  order: useTemplateMutation(projectId, (ids: string[]): Promise<IssueTemplate[]> =>
    orderTemplates(projectId, ids),
  ),
  remove: useTemplateMutation(projectId, (id: string): Promise<void> =>
    deleteTemplate(projectId, id),
  ),
})
