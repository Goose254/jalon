/** Fait télécharger un texte brut par le navigateur sous le nom donné. */
export const downloadTextFile = (fileName: string, content: string): void => {
  const url: string = URL.createObjectURL(new Blob([content], { type: 'text/plain;charset=utf-8' }))
  const link: HTMLAnchorElement = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.append(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}
