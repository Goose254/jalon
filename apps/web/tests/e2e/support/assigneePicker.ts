import type { Locator, Page } from '@playwright/test'

/**
 * Choisit une personne dans un sélecteur de responsable : ouvre la recherche quand la ligne choisie est affichée, saisit
 * `typed` puis clique l'option qui porte `name`. La liste est rendue hors de la fenêtre, d'où la recherche sur la page.
 */
export const pickAssignee = async (
  scope: Page | Locator,
  label: string,
  name: string | RegExp,
  typed: string = '',
): Promise<void> => {
  const page: Page =
    'page' in scope && typeof scope.page === 'function' ? scope.page() : (scope as Page)
  const change: Locator = scope.getByRole('button', { name: `Changer : ${label}`, exact: true })
  if ((await change.count()) > 0) {
    await change.click()
  }
  const field: Locator = scope.getByRole('textbox', { name: label, exact: true })
  await field.fill(typed)
  await page.getByRole('listbox').getByRole('option', { name }).click()
}
