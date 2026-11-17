/** Les noms qu'une version peut porter côté GitLab : avec ou sans `v` initial. */
export const versionNameVariants = (name: string): string[] => {
  const bare = name.replace(/^[vV]/, '')

  return [...new Set([name, bare, `v${bare}`])]
}
