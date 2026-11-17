// -- Imports internes --
import type { JiraPerson } from './jira-schemas.js'

export type PersonState = 'mapped' | 'left empty' | 'not in the mapping file'

/**
 * Les comptes Jira rencontrés pendant l'import et leur correspondance : un compte relié à un utilisateur Jalon,
 * laissé vide (`null` dans le fichier) ou absent du fichier. Rien d'autre qu'un nom d'affichage n'est retenu.
 */
export class People {
  private readonly seen = new Map<string, string>()
  private readonly types = new Map<string, string>()

  /** `mapping` : compte Jira vers identifiant d'utilisateur Jalon, ou `null` pour un compte laissé vide. */
  constructor(private readonly mapping: ReadonlyMap<string, string | null>) {}

  /** Note le compte et rend l'utilisateur Jalon qui lui correspond (`null` : champ laissé vide). */
  see(person: JiraPerson | null | undefined): string | null {
    if (person === null || person === undefined) {
      return null
    }
    this.seenName(person.accountId, person.displayName)
    if (person.accountType !== undefined) {
      this.types.set(person.accountId, person.accountType)
    }

    return this.userId(person.accountId)
  }

  seenName(accountId: string, displayName: string): void {
    if (accountId !== '' && (displayName !== '' || !this.seen.has(accountId))) {
      this.seen.set(accountId, displayName)
    }
  }

  userId(accountId: string): string | null {
    return this.mapping.get(accountId) ?? null
  }

  state(accountId: string): PersonState {
    if (!this.mapping.has(accountId)) {
      return 'not in the mapping file'
    }

    return this.mapping.get(accountId) === null ? 'left empty' : 'mapped'
  }

  /** Les comptes vus, triés par nom d'affichage puis identifiant : l'ordre du rapport et du modèle de correspondance. */
  entries(): {
    accountId: string
    displayName: string
    state: PersonState
    accountType: string | null
  }[] {
    return [...this.seen.entries()]
      .map(([accountId, displayName]) => ({
        accountId,
        displayName,
        state: this.state(accountId),
        accountType: this.types.get(accountId) ?? null,
      }))
      .sort(
        (a, b) =>
          a.displayName.localeCompare(b.displayName) || a.accountId.localeCompare(b.accountId),
      )
  }
}
