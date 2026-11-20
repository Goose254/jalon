/** Clés de cache des espaces documentaires : toutes sous `spaces`, pour invalider d'un seul geste. */
export const SPACE_KEYS = {
  all: ['spaces'] as const,
  list: (state: string): readonly unknown[] => ['spaces', 'list', state],
  members: (spaceId: string): readonly unknown[] => ['spaces', 'members', spaceId],
  roles: (spaceId: string): readonly unknown[] => ['spaces', 'roles', spaceId],
  tree: (spaceId: string): readonly unknown[] => ['spaces', 'tree', spaceId],
  archived: (spaceId: string): readonly unknown[] => ['spaces', 'archived', spaceId],
  children: (spaceId: string, parentId: string | null): readonly unknown[] => [
    'spaces',
    'children',
    spaceId,
    parentId ?? 'root',
  ],
  adminList: ['spaces', 'admin'] as const,
  orphans: ['spaces', 'orphans'] as const,
}

/** Clés de cache des pages : toutes sous `pages`. */
export const PAGE_KEYS = {
  all: ['pages'] as const,
  detail: (pageId: string): readonly unknown[] => ['pages', 'detail', pageId],
  restrictions: (pageId: string): readonly unknown[] => ['pages', 'restrictions', pageId],
  versions: (pageId: string): readonly unknown[] => ['pages', 'versions', pageId],
  version: (pageId: string, versionId: string): readonly unknown[] => [
    'pages',
    'version',
    pageId,
    versionId,
  ],
  comments: (pageId: string): readonly unknown[] => ['pages', 'comments', pageId],
  attachments: (pageId: string): readonly unknown[] => ['pages', 'attachments', pageId],
  references: (pageId: string): readonly unknown[] => ['pages', 'references', pageId],
  mentionedIn: (pageId: string): readonly unknown[] => ['pages', 'mentioned-in', pageId],
  resolved: (id: string): readonly unknown[] => ['pages', 'resolved', id],
  relations: (pageId: string): readonly unknown[] => ['pages', 'relations', pageId],
  listing: (
    spaceId: string,
    pageId: string | null,
    sort: string = 'manual:asc',
  ): readonly unknown[] => ['pages', 'listing', spaceId, pageId ?? 'root', sort],
  favourites: ['pages', 'favourites'] as const,
}
