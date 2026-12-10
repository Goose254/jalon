/** Clés de cache des modèles de ticket : une liste par projet, que lisent les réglages et le formulaire de création. */
export const TEMPLATE_KEYS = {
  root: (projectId: string): readonly unknown[] => ['templates', projectId],
}
