// -- Imports internes --
import type { SpacePlan } from './confluence-types.js'

/** Identifiant de remplacement d'une page ou d'une pièce jointe pendant le rapport à blanc : rien n'existe encore. */
export const PLACEHOLDER_ID = '00000000-0000-7000-8000-000000000000'

/**
 * Les pages que l'import a retenues, de tous les espaces du passage : pour un lien, de l'identifiant Confluence ou de
 * l'espace et du titre à la page de Jalon. Un titre est unique dans un espace Confluence.
 */
export class PageIndex {
  private readonly byTitle = new Map<string, string>()
  private readonly jalon = new Map<string, string>()
  private readonly known = new Set<string>()

  add(plan: SpacePlan): void {
    // Un lien de page ne vise jamais un dossier.
    for (const page of plan.pages.filter((entry) => entry.kind === 'page')) {
      this.known.add(page.id)
      this.byTitle.set(`${plan.space.key}\u0000${page.title}`, page.id)
      if (page.jalonId !== null) {
        this.jalon.set(page.id, page.jalonId)
      }
    }
  }

  setJalon(confluenceId: string, jalonId: string): void {
    this.jalon.set(confluenceId, jalonId)
  }

  /** Le résolveur de liens : `placeholder` répond par un identifiant de remplacement à toute page retenue. */
  resolver(placeholder: boolean): {
    pageById: (id: string) => string | null
    pageByTitle: (spaceKey: string, title: string) => string | null
  } {
    const pageById = (id: string): string | null =>
      placeholder ? (this.known.has(id) ? PLACEHOLDER_ID : null) : (this.jalon.get(id) ?? null)

    return {
      pageById,
      pageByTitle: (spaceKey, title) => {
        const id = this.byTitle.get(`${spaceKey}\u0000${title}`)

        return id === undefined ? null : pageById(id)
      },
    }
  }
}
