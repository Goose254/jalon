import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { MarkdownImportDialog } from '@/pages/spaces/import/MarkdownImportDialog'
import type { SpaceView } from '@/types/spaces/spaces.types'
import { mockAuthApi, type FakeReply } from '@tests/utils/authApi'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const SPACE: SpaceView = {
  id: 's1',
  key: 'WIKI',
  name: 'Guide',
  description: '',
  projectId: null,
  archivedAt: null,
  createdAt: '2026-10-01T09:00:00.000Z',
  permissions: ['page.read', 'page.create'],
}

const pageBody = (id: string, title: string): object => ({
  id,
  spaceId: 's1',
  spaceKey: 'WIKI',
  parentId: 'f1',
  title,
  kind: 'page',
  icon: null,
  iconColor: null,
  rank: 'a',
  content: { type: 'doc', content: [] },
  contentFlagged: false,
  author: null,
  lastEditor: null,
  archivedAt: null,
  createdAt: '2026-10-01T09:00:00.000Z',
  updatedAt: '2026-10-01T09:00:00.000Z',
  viewRestricted: false,
  editRestricted: false,
  ancestors: [],
  permissions: ['page.read'],
})

const md = (name: string, text: string): File => new File([text], name, { type: 'text/markdown' })

afterEach(() => {
  vi.unstubAllGlobals()
})

const open = (onOpen = vi.fn()) =>
  renderWithProviders(
    <MarkdownImportDialog
      space={SPACE}
      parent={{ id: 'f1', title: 'Dossier' }}
      opened
      onClose={vi.fn()}
      onOpen={onOpen}
    />,
  )

describe("boîte d'import Markdown", () => {
  it('liste les fichiers avec leur titre modifiable et signale les refus avant l envoi', async () => {
    const user = userEvent.setup()
    open()

    expect(screen.getByRole('dialog', { name: 'Importer dans Dossier' })).toBeInTheDocument()
    await user.upload(screen.getByLabelText('Fichiers Markdown à importer'), [
      md('guide.md', '# Guide\n\nTexte'),
      md('vide.md', '   '),
    ])

    const title = await screen.findByLabelText('Titre de la page tirée de guide.md')
    expect(title).toHaveValue('Guide')
    expect(screen.getByText('Ce fichier est vide.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Importer 1 fichier' })).toBeEnabled()

    await user.clear(title)
    expect(screen.getByText('Donnez un titre à la page.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Importer 1 fichier' })).toBeDisabled()
    await user.type(title, 'Mon guide')
    await user.click(screen.getByRole('button', { name: 'Retirer vide.md' }))
    expect(screen.queryByText('vide.md')).not.toBeInTheDocument()
  })

  it('envoie les fichiers un par un, montre l issue de chacun et ouvre la première page', async () => {
    const user = userEvent.setup()
    const onOpen = vi.fn()
    let calls = 0
    const { sent } = mockAuthApi({
      'POST /api/spaces/s1/pages': (): FakeReply => {
        calls += 1

        return calls === 1
          ? { status: 201, body: pageBody('p1', 'Guide') }
          : { status: 400, body: { statusCode: 400, message: 'markdown: the text is too long' } }
      },
    })
    open(onOpen)

    await user.upload(screen.getByLabelText('Fichiers Markdown à importer'), [
      md('guide.md', '# Guide\n\nTexte'),
      md('long.md', 'Long'),
    ])
    await user.click(await screen.findByRole('button', { name: 'Importer 2 fichiers' }))

    expect(await screen.findByText('1 page importée. 1 fichier refusé.')).toBeInTheDocument()
    expect(sent['POST /api/spaces/s1/pages']).toEqual([
      { title: 'Guide', parentId: 'f1', markdown: '# Guide\n\nTexte' },
      { title: 'long', parentId: 'f1', markdown: 'Long' },
    ])
    const list = screen.getByRole('list', { name: 'Fichiers choisis' })
    expect(within(list).getByText('Importée')).toBeInTheDocument()
    expect(within(list).getByText('Refusée')).toBeInTheDocument()
    expect(within(list).getByText(/n'a pas pu être converti/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Ouvrir la première page' }))
    await waitFor(() => expect(onOpen).toHaveBeenCalledWith('p1'))
  })
})
