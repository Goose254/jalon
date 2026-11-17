/** Date d'un horodatage Jira (`2024-03-01T10:15:30.000+0100`, décalage sans deux-points compris) ; `null` quand il est illisible. */
export const parseJiraDate = (value: string | null | undefined): Date | null => {
  if (value === null || value === undefined) {
    return null
  }
  const date = new Date(value.replace(/([+-]\d{2})(\d{2})$/, '$1:$2'))

  return Number.isNaN(date.getTime()) ? null : date
}
