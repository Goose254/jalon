// -- Imports internes --
import type { VersionGroups } from '@/pages/projects/versions/versions.types'
import type {
  PlanningTotals,
  SummaryGroup,
  SummaryIssue,
  Version,
  VersionSummary,
} from '@/types/releases/releases.types'
import { compareText } from '@/utils/locale.utils'

/** Date d'une version pour le tri : une version sans date passe après les autres. */
const byDate =
  (pick: (version: Version) => string | null, sign: 1 | -1): ((a: Version, b: Version) => number) =>
  (a: Version, b: Version): number => {
    const left: string | null = pick(a)
    const right: string | null = pick(b)
    if (left === null || right === null) {
      return left === right ? compareText(a.name, b.name) : left === null ? 1 : -1
    }

    return sign * left.localeCompare(right) || compareText(a.name, b.name)
  }

/**
 * Versions par état. À venir : la sortie la plus proche d'abord ; publiées : la plus récente d'abord ;
 * archivées : la sortie la plus récente d'abord.
 */
export const groupVersions = (versions: readonly Version[]): VersionGroups => ({
  upcoming: versions
    .filter((version: Version): boolean => version.state === 'unreleased')
    .sort(byDate((version: Version): string | null => version.releaseDate, 1)),
  released: versions
    .filter((version: Version): boolean => version.state === 'released')
    .sort(byDate((version: Version): string | null => version.releasedAt, -1)),
  archived: versions
    .filter((version: Version): boolean => version.state === 'archived')
    .sort(byDate((version: Version): string | null => version.releaseDate, -1)),
})

/** Ce qui n'est pas terminé dans une version : des tickets et des points. */
export const unfinishedOf = (totals: PlanningTotals): { issues: number; points: number } => ({
  issues: Math.max(0, totals.issues - totals.doneIssues),
  points: Math.max(0, Math.round((totals.points - totals.donePoints) * 10) / 10),
})

/**
 * Notes de version en Markdown : un titre par type de ticket, puis une ligne par ticket avec sa clé et son titre.
 * Les types sans ticket n'y figurent pas.
 */
export const releaseNotesMarkdown = (summary: VersionSummary): string =>
  summary.groups
    .filter((group: SummaryGroup): boolean => group.issues.length > 0)
    .map(
      (group: SummaryGroup): string =>
        `## ${group.type.name}\n\n${group.issues
          .map((issue: SummaryIssue): string => `- ${issue.key} ${issue.title}`)
          .join('\n')}`,
    )
    .join('\n\n')
