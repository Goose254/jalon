import type { Page, Route } from '@playwright/test'

import { mockAccountApi } from '@tests/e2e/support/accountApi'
import { installAdminApi } from '@tests/e2e/support/adminApi'
import { expect, test } from '@tests/e2e/support/test'

const REQUEST_ID: string = 'Q'.repeat(43)
const CONSENT: string = `/assistant/autoriser?demande=${REQUEST_ID}`
const CALLBACK: string = 'http://127.0.0.1:8765/callback'

const ME = {
  id: 'u1',
  email: 'camille.laurent@example.com',
  displayName: 'Camille Laurent',
  isInstanceAdmin: false,
  instancePermissions: [],
}

const REQUEST = {
  client: {
    name: 'Claude Code',
    redirectHost: '127.0.0.1:8765',
    loopback: true,
    registeredAt: new Date(Date.now() - 2 * 60_000).toISOString(),
  },
  offersWrite: true,
  projects: [
    { id: '00000000-0000-7000-8000-000000000001', key: 'ALPHA', name: 'Projet Alpha' },
    { id: '00000000-0000-7000-8000-000000000002', key: 'BETA', name: 'Projet Bêta' },
  ],
  spaces: [{ id: '00000000-0000-7000-8000-000000000003', key: 'DOC', name: 'Documentation' }],
}

type ConsentApi = { sent: unknown[]; signedIn: boolean }

type ConsentOptions = {
  signedIn?: boolean
  decisionStatus?: number
  sso?: boolean
  disabled?: boolean
}

const json = (route: Route, status: number, body: unknown = {}): Promise<void> =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })

/** Le faux serveur de l'écran de consentement ; l'adresse de retour du client répond une page simple. */
const mockConsentApi = async (page: Page, options: ConsentOptions = {}): Promise<ConsentApi> => {
  const state: ConsentApi = { sent: [], signedIn: options.signedIn ?? true }
  await page.route(`${CALLBACK}**`, (route: Route) =>
    route.fulfill({ status: 200, contentType: 'text/html', body: '<p>Retour du client</p>' }),
  )
  await page.route(
    (url: URL): boolean => url.pathname.startsWith('/api/'),
    async (route: Route): Promise<void> => {
      const request = route.request()
      const key: string = `${request.method()} ${new URL(request.url()).pathname}`
      if (key === 'GET /api/auth/me') {
        return state.signedIn ? json(route, 200, ME) : json(route, 401)
      }
      if (key === 'GET /api/auth/methods') {
        return json(route, 200, {
          password: true,
          gitlab: options.sso === true,
          ssoLabel: 'GitLab',
        })
      }
      if (key === 'GET /api/auth/oidc/start') {
        // Le fournisseur accepte et renvoie à l'accueil de l'application, comme le retour du serveur.
        state.signedIn = true

        return route.fulfill({ status: 302, headers: { Location: '/' } })
      }
      if (key === `GET /api/assistants/requests/${REQUEST_ID}`) {
        if (!state.signedIn) {
          return json(route, 401)
        }

        return options.disabled === true
          ? json(route, 404, {
              statusCode: 404,
              message: 'Introuvable.',
              reason: 'personal_disabled',
            })
          : json(route, 200, REQUEST)
      }
      if (key === `POST /api/assistants/requests/${REQUEST_ID}/decision`) {
        state.sent.push(JSON.parse(request.postData() ?? '{}'))
        const status: number = options.decisionStatus ?? 200

        return status === 200
          ? json(route, 200, { redirect: `${CALLBACK}?code=abc&state=s&iss=x` })
          : json(route, status, { statusCode: status, reason: 'connection_limit', message: 'x' })
      }

      return json(route, 404)
    },
  )

  return state
}

test.describe("écran de consentement d'un assistant", () => {
  test('approuve en lecture et écriture, limité à un projet, et repart vers le client', async ({
    page,
  }) => {
    const api = await mockConsentApi(page)
    await page.goto(CONSENT)

    await expect(
      page.getByRole('heading', { name: 'Autoriser un assistant', level: 1 }),
    ).toBeVisible()
    await expect(page.getByText('Camille Laurent (camille.laurent@example.com)')).toBeVisible()
    await expect(page.getByText("Nom déclaré par l'application, non vérifié")).toBeVisible()
    await expect(page.getByText('127.0.0.1:8765')).toBeVisible()
    await expect(page.getByText('Inscrite sur Jalon')).toBeVisible()
    await expect(page.getByText('il y a 2 min')).toBeVisible()
    await expect(page.getByRole('radio', { name: /Lecture seule/ })).toBeChecked()

    await page.getByText('Lecture et écriture', { exact: true }).click()
    await page.getByText('Une sélection', { exact: true }).click()
    await page.getByRole('checkbox', { name: 'ALPHA - Projet Alpha' }).check()
    await page.getByRole('button', { name: 'Autoriser' }).click()

    await expect(page.getByText('Retour du client')).toBeVisible()
    expect(api.sent).toEqual([
      {
        approve: true,
        access: 'write',
        projects: ['00000000-0000-7000-8000-000000000001'],
        spaces: [],
      },
    ])
  })

  test('refuse, et rend le refus au client', async ({ page }) => {
    const api = await mockConsentApi(page)
    await page.goto(CONSENT)

    await page.getByRole('button', { name: 'Refuser' }).click()

    await expect(page.getByText('Retour du client')).toBeVisible()
    expect(api.sent).toEqual([{ approve: false }])
  })

  test('sans session, envoie à la connexion', async ({ page }) => {
    await mockConsentApi(page, { signedIn: false })
    await page.goto(CONSENT)

    await expect(page).toHaveURL(/\/connexion$/)
    expect(await page.evaluate(() => window.sessionStorage.getItem('jalon.consentReturn'))).toBe(
      REQUEST_ID,
    )
  })

  test('montre les erreurs posées par le serveur, sans jamais repartir vers le client', async ({
    page,
  }) => {
    await mockConsentApi(page)
    await page.goto('/assistant/autoriser?erreur=demande')

    await expect(page.getByText(/Cette demande de connexion n'est pas valable/)).toBeVisible()
    await expect(page.getByRole('button', { name: 'Autoriser' })).toHaveCount(0)
  })

  test('après une connexion par le fournisseur, reprend la demande puis oublie la valeur retenue', async ({
    page,
  }) => {
    await mockConsentApi(page, { signedIn: false, sso: true })
    await page.goto(CONSENT)
    await expect(page).toHaveURL(/\/connexion$/)

    await page.getByRole('button', { name: 'Continuer avec GitLab' }).click()

    await expect(page).toHaveURL(new RegExp(`/assistant/autoriser\\?demande=${REQUEST_ID}$`))
    await expect(page.getByRole('button', { name: 'Autoriser' })).toBeVisible()
    expect(
      await page.evaluate(() => window.sessionStorage.getItem('jalon.consentReturn')),
    ).toBeNull()
  })

  test("dit quand l'administrateur n'a pas activé les connexions personnelles", async ({
    page,
  }) => {
    await mockConsentApi(page, { disabled: true })
    await page.goto(CONSENT)

    await expect(page.getByText(/L'administrateur de cette instance n'a pas activé/)).toBeVisible()
    await expect(page.getByRole('button', { name: 'Autoriser' })).toHaveCount(0)
  })

  test("dit quand le nombre maximal d'assistants est atteint", async ({ page }) => {
    await mockConsentApi(page, { decisionStatus: 409 })
    await page.goto(CONSENT)

    await page.getByRole('button', { name: 'Autoriser' }).click()

    await expect(page.getByText(/nombre maximal d'assistants connectés/)).toBeVisible()
  })

  test("tient à la largeur d'un téléphone, en thème sombre", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.emulateMedia({ colorScheme: 'dark' })
    await mockConsentApi(page)
    await page.goto(CONSENT)

    await expect(page.getByRole('button', { name: 'Autoriser' })).toBeVisible()
    const overflow: boolean = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    )
    expect(overflow).toBe(false)
  })
})

test.describe('assistants connectés', () => {
  test('la personne voit son assistant et le révoque après confirmation', async ({ page }) => {
    const api = await mockAccountApi(page)
    await page.goto('/compte/securite')

    const table = page.getByRole('table', { name: 'Assistants autorisés sur votre compte' })
    await expect(table.getByText('Claude Code')).toBeVisible()
    await expect(table.getByText('Lecture et écriture')).toBeVisible()
    await expect(table.getByText('ALPHA')).toBeVisible()

    await page.getByRole('button', { name: "Révoquer l'accès de Claude Code" }).click()
    await page
      .getByRole('alertdialog', { name: "Révoquer l'accès de Claude Code ?" })
      .getByRole('button', { name: "Révoquer l'accès" })
      .click()

    await expect(page.getByText("Aucun assistant n'est connecté à votre compte.")).toBeVisible()
    expect(api.assistants).toEqual([])
  })

  test("l'administration voit l'assistant d'un compte et le révoque", async ({ page }) => {
    const state = await installAdminApi(page)
    await page.goto('/administration/utilisateurs')

    await page
      .getByRole('table', { name: "Utilisateurs de l'instance" })
      .getByText('Sam Durand')
      .click()
    const panel = page.getByRole('dialog', { name: "Détail de l'utilisateur" })
    await expect(panel.getByRole('heading', { name: 'Assistants connectés (1)' })).toBeVisible()
    await panel.getByRole('button', { name: "Révoquer l'accès de Claude Code" }).click()
    await page
      .getByRole('alertdialog', { name: "Révoquer l'accès de Claude Code ?" })
      .getByRole('button', { name: "Révoquer l'accès" })
      .click()

    await expect(panel.getByRole('heading', { name: 'Assistants connectés (0)' })).toBeVisible()
    expect(state.assistantIds).toEqual([])
  })
})
