/** Clés de cache de l'accès invité : l'espace de l'invité, et les partages vus par les membres. */
export const GUEST_KEYS = {
  me: ['guest', 'me'] as readonly unknown[],
  items: ['guest', 'items'] as readonly unknown[],
  ticket: (shareId: string): readonly unknown[] => ['guest', 'ticket', shareId],
  comments: (shareId: string): readonly unknown[] => ['guest', 'ticket', shareId, 'comments'],
  page: (shareId: string): readonly unknown[] => ['guest', 'page', shareId],
  issueShares: (projectId: string, number: number): readonly unknown[] => [
    'guest-shares',
    'issue',
    projectId,
    number,
  ],
  pageShares: (pageId: string): readonly unknown[] => ['guest-shares', 'page', pageId],
  scope: (kind: 'project' | 'space', id: string): readonly unknown[] => ['guest-scope', kind, id],
  admin: ['guest-admin'] as readonly unknown[],
}
