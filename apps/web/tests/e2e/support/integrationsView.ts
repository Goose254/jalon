import type { Locator, Page } from '@playwright/test'

/** La section (carte) dont le titre de niveau 2 porte ce nom. */
export const sectionOf = (page: Page, title: string): Locator =>
  page
    .locator('section')
    .filter({ has: page.getByRole('heading', { level: 2, name: title, exact: true }) })

/** Vrai si la valeur figure encore quelque part dans le document : texte, attributs ou valeur d'un champ. */
export const secretInDom = (page: Page, secret: string): Promise<boolean> =>
  page.evaluate((value: string): boolean => {
    const fields: boolean = [...document.querySelectorAll('input, textarea')].some((field) =>
      (field as HTMLInputElement).value.includes(value),
    )

    return fields || document.documentElement.outerHTML.includes(value)
  }, secret)
