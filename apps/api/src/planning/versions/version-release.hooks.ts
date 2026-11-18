// -- Imports bibliothèques --
import { Injectable, Logger } from '@nestjs/common'

/** Une version vient d'être livrée depuis l'application. */
export type VersionReleasedEvent = {
  projectId: string
  versionId: string
  name: string
  /** Date de livraison au format `AAAA-MM-JJ`. */
  releaseDate: string | null
}

export type VersionReleasedListener = (event: VersionReleasedEvent) => Promise<void>

/** Dit si livrer une version du projet déclenche une publication hors de l'application. */
export type ReleaseSyncProbe = (projectId: string) => Promise<boolean>

/**
 * Les écouteurs de la livraison d'une version, enregistrés par les modules qui en dépendent (le lien GitLab, par
 * exemple) : la planification ne les connaît pas. Un écouteur qui échoue n'annule jamais la livraison.
 */
@Injectable()
export class VersionReleaseHooks {
  private readonly logger = new Logger(VersionReleaseHooks.name)
  private readonly listeners: VersionReleasedListener[] = []
  private readonly probes: ReleaseSyncProbe[] = []

  on(listener: VersionReleasedListener): void {
    this.listeners.push(listener)
  }

  onSync(probe: ReleaseSyncProbe): void {
    this.probes.push(probe)
  }

  /** Vrai quand au moins un module publie la version livrée du projet. */
  async publishes(projectId: string): Promise<boolean> {
    for (const probe of this.probes) {
      if (await probe(projectId)) {
        return true
      }
    }

    return false
  }

  async notify(event: VersionReleasedEvent): Promise<void> {
    for (const listener of this.listeners) {
      try {
        await listener(event)
      } catch {
        this.logger.warn(`Release listener failed for version ${event.versionId}`)
      }
    }
  }
}
