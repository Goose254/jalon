/** Projet ou espace autonome dont on gère les invités */
export type GuestScopeRef = {
  kind: 'project' | 'space'
  id: string
}

/** Élément qu'on partage : un ticket (projet et numéro) ou une page */
export type GuestShareTarget =
  { kind: 'ticket'; projectId: string; number: number } | { kind: 'page'; pageId: string }
