/** Résultat d'une version prise sur demande : la version, créée ou, quand rien n'a changé, la dernière. */
export type SnapshotOutcome = { id: string; sequence: number; created: boolean }

/**
 * L'accès des autres modules à l'historique d'une page ouverte : prendre une version de l'état courant du document
 * collaboratif, y compris ce qui n'est pas encore enregistré.
 */
export abstract class PageVersionWriter {
  /** `null` quand la page n'existe plus. Lève un 409 quand l'état courant ne donne pas un document valide. */
  abstract snapshot(
    pageId: string,
    input: { origin: 'manual' | 'restore'; label: string | null; authorId: string | null },
  ): Promise<SnapshotOutcome | null>
}
