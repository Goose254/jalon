import { gradientPng } from '@tests/e2e/support/avatarImages'
import { snap } from '@tests/e2e/support/evidence'
import { PROJECT_IDS } from '@tests/e2e/support/projectsApi'
import { expect, test } from '@tests/e2e/support/test'
import { installTicketScreens } from '@tests/e2e/support/ticketsApi'
import { PEOPLE, paragraph } from '@tests/e2e/support/ticketsData'

const BASE: string = `/projets/${PROJECT_IDS.alpha}/tickets`

test.describe('avatars à côté des noms, sur un ticket', () => {
  test("montre la photo, l'image intégrée et les initiales du responsable, du déclarant et des auteurs de commentaires", async ({
    page,
  }) => {
    const state = await installTicketScreens(page)
    const photo = { kind: 'image', version: 1 }
    const preset = { kind: 'preset', preset: 'orbit' }
    const ada = { ...PEOPLE.ada, avatar: photo } as never
    const sam = { ...PEOPLE.sam, avatar: preset } as never
    const ticket = state.issues.find((issue) => issue.number === 2)
    if (ticket === undefined) {
      throw new Error('ticket de test absent')
    }
    ticket.reporter = ada
    ticket.assignee = sam
    state.comments[2] = [
      {
        id: 'c1',
        author: ada,
        body: paragraph('Je regarde le cas ce matin.'),
        createdAt: '2026-11-17T09:00:00.000Z',
        editedAt: null,
      },
      {
        id: 'c2',
        author: sam,
        body: paragraph("Merci, c'est assigné."),
        createdAt: '2026-11-17T09:30:00.000Z',
        editedAt: null,
      },
      {
        id: 'c3',
        author: { ...PEOPLE.lea } as never,
        body: paragraph('Sans image : les initiales.'),
        createdAt: '2026-11-17T10:00:00.000Z',
        editedAt: null,
      },
    ]
    await page.route('**/api/avatars/**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'image/png',
        body: gradientPng(256, 256, [27, 47, 88]),
      }),
    )
    await page.goto(`${BASE}/2`)

    await expect(page.getByText('Je regarde le cas ce matin.')).toBeVisible()
    await expect(page.locator('main img[src*="/api/avatars/"]').first()).toBeVisible()
    await expect(page.locator('main [data-preset="orbit"]').first()).toBeVisible()
    await expect(page.getByText('Sans image : les initiales.')).toBeVisible()
    await snap(page, 'ticket-view-pictures')
  })

  test('une image qui ne se charge pas laisse les initiales, sans décaler la ligne', async ({
    page,
  }) => {
    const state = await installTicketScreens(page)
    const ticket = state.issues.find((issue) => issue.number === 2)
    if (ticket === undefined) {
      throw new Error('ticket de test absent')
    }
    ticket.assignee = { ...PEOPLE.sam, avatar: { kind: 'image', version: 1 } } as never
    ticket.reporter = { ...PEOPLE.ada, avatar: { kind: 'initials' } } as never
    await page.route('**/api/avatars/**', (route) => route.fulfill({ status: 404 }))
    await page.goto(`${BASE}/2`)

    const avatar = page.locator('main [data-avatar-kind="image"]').first()
    await expect(avatar).toBeVisible()
    await expect(avatar.locator('img')).toHaveCount(0)
    await expect(avatar).toContainText('SD')
    const box = await avatar.boundingBox()
    const reference = await page.locator('main [data-avatar-kind="initials"]').first().boundingBox()
    expect(box?.width).toBeCloseTo(reference?.width ?? 0, 0)
    expect(box?.height).toBeCloseTo(reference?.height ?? 0, 0)
  })
})
