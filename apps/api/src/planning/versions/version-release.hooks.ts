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

/**
 * Les écouteurs de la livraison d'une version, enregistrés par les modules qui en dépendent (le lien GitLab, par
 * exemple) : la planification ne les connaît pas. Un écouteur qui échoue n'annule jamais la livraison.
 */
@Injectable()
export class VersionReleaseHooks {
  private readonly logger = new Logger(VersionReleaseHooks.name)
  private readonly listeners: VersionReleasedListener[] = []

  on(listener: VersionReleasedListener): void {
    this.listeners.push(listener)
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
