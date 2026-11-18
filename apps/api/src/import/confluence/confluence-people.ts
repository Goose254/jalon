// -- Imports internes --
import type { ConfluenceClient } from './confluence-client.js'
import type { People } from '../jira/people.js'

/**
 * Les noms d'affichage des comptes Atlassian que l'import rencontre (auteurs, personnes restreintes, mentions) : un
 * nom est demandé une seule fois à Confluence, puis noté dans la liste des personnes du rapport.
 */
export class PeopleDirectory {
  private readonly names = new Map<string, string>()

  constructor(
    private readonly client: ConfluenceClient,
    readonly people: People,
  ) {}

  nameOf(accountId: string): string {
    return this.names.get(accountId) ?? ''
  }

  userOf(accountId: string): string | null {
    return this.people.userId(accountId)
  }

  /** Demande le nom des comptes pas encore connus ; un compte sans nom est noté quand même. */
  async learn(accountIds: Iterable<string | null | undefined>): Promise<void> {
    for (const accountId of accountIds) {
      if (
        accountId === null ||
        accountId === undefined ||
        accountId === '' ||
        this.names.has(accountId)
      ) {
        continue
      }
      const user = await this.client.user(accountId)
      const name = user?.displayName || user?.publicName || ''
      this.names.set(accountId, name)
      this.people.seenName(accountId, name)
    }
  }
}
