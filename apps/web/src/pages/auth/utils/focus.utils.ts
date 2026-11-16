/** Donne le focus à l'élément portant cet identifiant, s'il existe. */
export const focusElementById = (id: string): void => {
  document.getElementById(id)?.focus()
}
