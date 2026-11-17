/** Clés de cache des versions, des epics et de la feuille de route : tout est sous `releases` d'un projet, pour invalider d'un geste. */
export const RELEASE_KEYS = {
  all: (projectId: string): readonly unknown[] => ['projects', projectId, 'releases'],
  versions: (projectId: string): readonly unknown[] => [
    'projects',
    projectId,
    'releases',
    'versions',
  ],
  versionIssues: (projectId: string, versionId: string): readonly unknown[] => [
    'projects',
    projectId,
    'releases',
    'versions',
    versionId,
    'issues',
  ],
  versionSummary: (projectId: string, versionId: string): readonly unknown[] => [
    'projects',
    projectId,
    'releases',
    'versions',
    versionId,
    'summary',
  ],
  epics: (projectId: string): readonly unknown[] => ['projects', projectId, 'releases', 'epics'],
  roadmap: (projectId: string): readonly unknown[] => [
    'projects',
    projectId,
    'releases',
    'roadmap',
  ],
  sprints: (projectId: string): readonly unknown[] => [
    'projects',
    projectId,
    'releases',
    'sprints',
  ],
}
