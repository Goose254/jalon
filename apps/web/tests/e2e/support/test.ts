import { expect, test as base } from '@playwright/test'

import { EMPTY_PROJECT_OVERVIEW } from '@tests/e2e/support/projectOverviewApi'

/** Chemins que le faux serveur doit tous couvrir : l'API et la co-édition. */
const BACKEND_PATH = /^\/(api\/|collab(\/|$))/

/**
 * `test` de Playwright, avec un filet : une requête vers l'API ou la co-édition qu'aucun faux serveur du test n'a
 * prise reçoit un 501, et le test échoue en nommant le chemin. Rien ne traverse ainsi le proxy du serveur de
 * développement vers une vraie API. Les routes de page l'emportent sur celle du contexte : seules les requêtes
 * sans maître arrivent ici.
 */
export const test = base.extend({
  context: async ({ context }, provide) => {
    const unmocked: string[] = []
    await context.route(
      (url: URL): boolean => BACKEND_PATH.test(url.pathname),
      async (route) => {
        const request = route.request()
        unmocked.push(`${request.method()} ${new URL(request.url()).pathname}`)
        await route.fulfill({
          status: 501,
          contentType: 'application/json',
          body: JSON.stringify({ statusCode: 501, message: 'Requête sans faux serveur' }),
        })
      },
    )
    // L'état de l'instance précède tout écran : par défaut elle est installée ; un test qui veut le contraire le simule.
    await context.route('**/api/instance', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          configured: true,
          name: 'Jalon',
          timezone: 'Europe/Paris',
          dateFormat: 'long',
        }),
      }),
    )
    // Les consultations récentes et l'index des rapports se demandent depuis les fiches et les onglets de projet :
    // sans scénario, rien n'est noté et aucun rapport n'est proposé.
    await context.route('**/api/recents', (route) =>
      route.request().method() === 'POST'
        ? route.fulfill({ status: 204 })
        : route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({ items: [] }),
          }),
    )
    await context.route(/\/api\/projects\/[^/]+\/reports$/, (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ available: false, hasIssues: false, sprints: [], versions: [] }),
      }),
    )
    // L'aperçu d'un projet demande son tableau de bord : sans scénario, un projet vide sans sprints.
    await context.route(/\/api\/projects\/[^/]+\/overview$/, (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(EMPTY_PROJECT_OVERVIEW),
      }),
    )
    // Les fiches de ticket et les pages demandent leurs partages avec des invités : sans scénario, aucun partage et
    // aucun droit de les gérer.
    await context.route(
      /\/api\/(projects\/[^/]+\/issues\/\d+|pages\/[^/]+)\/guest-shares$/,
      (route) =>
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ liveCount: 0, canManage: false, shares: [], candidates: [] }),
        }),
    )
    // La zone des paramètres lit les invités du projet ou de l'espace pour qui détient la clé : par défaut, l'accès
    // invité de l'instance est éteint et la section reste cachée.
    await context.route(/\/api\/(projects|spaces)\/[^/]+\/guests$/, (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ instanceEnabled: false, enabled: false, guests: [] }),
      }),
    )
    await context.routeWebSocket(
      (url: URL): boolean => BACKEND_PATH.test(url.pathname),
      async (socket) => {
        unmocked.push(`WS ${new URL(socket.url()).pathname}`)
        await socket.close({ code: 1008, reason: 'Requête sans faux serveur' })
      },
    )
    await provide(context)
    expect(unmocked, 'Requêtes /api ou /collab sans faux serveur').toEqual([])
  },
})

export { expect }
