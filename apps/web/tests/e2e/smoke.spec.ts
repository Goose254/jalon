import { expect, test } from '@tests/e2e/support/test'

test.beforeEach(async ({ page }) => {
  // Sans session : l'API n'est pas nécessaire, la réponse 401 est celle d'une visite anonyme.
  await page.route('**/api/auth/me', (route) =>
    route.fulfill({ status: 401, contentType: 'application/json', body: '{}' }),
  )
  await page.route('**/api/auth/methods', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ password: true, gitlab: false }),
    }),
  )
})

test("l'application charge et atterrit sur la connexion", async ({ page }) => {
  await page.goto('/')

  await expect(page).toHaveURL(/\/connexion$/)
  await expect(page.getByRole('heading', { name: 'Connexion' })).toBeVisible()
  await expect(page.getByRole('img', { name: 'Jalon' }).first()).toBeVisible()
})

test("les polices sont servies par l'origine de l'application", async ({ page, baseURL }) => {
  const fontUrls: string[] = []
  const externalUrls: string[] = []
  page.on('response', (response) => {
    const url: string = response.url()
    if (response.request().resourceType() === 'font') {
      fontUrls.push(url)
    }
    if (!url.startsWith(baseURL ?? '') && !url.startsWith('data:')) {
      externalUrls.push(url)
    }
  })

  await page.goto('/connexion')
  // Les polices se chargent à la première utilisation : on attend que les deux familles soient prêtes.
  await page.waitForFunction((): boolean => {
    const loaded: string[] = Array.from(document.fonts)
      .filter((face: FontFace): boolean => face.status === 'loaded')
      .map((face: FontFace): string => face.family)

    return (
      loaded.some((family: string): boolean => family.includes('Inter Variable')) &&
      loaded.some((family: string): boolean => family.includes('Bricolage Grotesque Variable'))
    )
  })

  expect(fontUrls.length).toBeGreaterThan(0)
  fontUrls.forEach((url: string): void => {
    expect(url.startsWith(baseURL ?? '')).toBe(true)
    expect(url).toMatch(/\.woff2(\?.*)?$/)
  })
  expect(externalUrls).toEqual([])
})
