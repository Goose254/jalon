import type { ReactElement } from 'react'
import { fireEvent, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useShortcuts, type ShortcutActions } from '@/components/ui/organisms/command/useShortcuts'
import { AssigneeRow } from '@/pages/projects/tickets/view/side/AssigneeRow'
import type { TicketContext } from '@/pages/projects/tickets/view/view.types'
import { useAuthStore } from '@/store/useAuthStore'
import { useDisplayStore } from '@/store/useDisplayStore'
import { mockApi } from '@tests/utils/mockApi'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const ADA = { id: 'u1', displayName: 'Ada Admin' }
const SAM = { id: 'u2', displayName: 'Sam Durand' }

const SHELL: ShortcutActions = {
  openPalette: () => undefined,
  openHelp: () => undefined,
  create: () => undefined,
  goHome: () => undefined,
  goProjects: () => undefined,
  goMine: () => undefined,
}

const context = (
  over: { assignee?: typeof ADA | null; assign?: boolean; read?: boolean } = {},
): { context: TicketContext; patch: ReturnType<typeof vi.fn> } => {
  const patch = vi.fn(async (): Promise<boolean> => true)

  return {
    patch,
    context: {
      project: { id: 'p1', permissions: over.read === false ? [] : ['project.read'] },
      issue: { id: 'i1', assignee: over.assignee ?? null },
      access: { assign: over.assign ?? true },
      editing: { patch, saving: false },
      people: [],
    } as unknown as TicketContext,
  }
}

/** La ligne sous le gestionnaire de raccourcis de la coque, qui porte la touche `i`. */
const Shell = ({ ctx }: { ctx: TicketContext }): ReactElement => {
  const enabled: boolean = useDisplayStore((state) => state.shortcutsEnabled)
  useShortcuts(SHELL, enabled)

  return (
    <dl>
      <AssigneeRow context={ctx} />
    </dl>
  )
}

const renderRow = (ctx: TicketContext): void => {
  renderWithProviders(<Shell ctx={ctx} />)
}

beforeEach(() => {
  mockApi({ 'GET /api/projects/p1/people': () => ({ body: { people: [SAM, ADA] } }) })
  useAuthStore.setState({
    user: { id: 'u1', email: 'ada@example.com', displayName: 'Ada Admin' } as never,
  })
  useDisplayStore.setState({ shortcutsEnabled: true })
})

afterEach(() => {
  useAuthStore.setState({ user: null })
  vi.unstubAllGlobals()
})

describe("responsable : « M'assigner »", () => {
  it('assigne la personne connectée en un clic quand le ticket est sans responsable', async () => {
    const { context: ctx, patch } = context()
    renderRow(ctx)

    await userEvent.click(screen.getByRole('button', { name: "M'assigner" }))

    expect(patch).toHaveBeenCalledWith({ assigneeId: 'u1' })
  })

  it("s'affiche aussi quand le ticket est assigné à quelqu'un d'autre", () => {
    renderRow(context({ assignee: SAM }).context)

    expect(screen.getByRole('button', { name: "M'assigner" })).toBeVisible()
  })

  it('ne s affiche pas quand la personne est déjà responsable', () => {
    renderRow(context({ assignee: ADA }).context)

    expect(screen.queryByRole('button', { name: "M'assigner" })).toBeNull()
  })

  it('ne s affiche pas quand le serveur ne donne pas la lecture du projet', () => {
    renderRow(context({ read: false }).context)

    expect(screen.queryByRole('button', { name: "M'assigner" })).toBeNull()
  })

  it('ne s affiche pas sans le droit d assigner', () => {
    renderRow(context({ assign: false }).context)

    expect(screen.queryByRole('button', { name: "M'assigner" })).toBeNull()
  })

  it('épingle l option en tête de liste ; la choisir au clavier enregistre aussitôt', async () => {
    const { context: ctx, patch } = context({ assignee: SAM })
    renderRow(ctx)

    await userEvent.click(screen.getByRole('button', { name: 'Modifier : Responsable' }))
    const search = screen.getByRole('textbox', { name: 'Responsable' })
    expect(search).toHaveFocus()
    await screen.findByRole('option', { name: /Sam Durand/ })
    const options = screen.getAllByRole('option')
    expect(options[0]).toHaveTextContent('Ada Admin (moi)')
    expect(options[1]).toHaveTextContent('Non assigné')

    await userEvent.keyboard('{ArrowDown}{Enter}')

    expect(patch).toHaveBeenCalledWith({ assigneeId: 'u1' })
    expect(await screen.findByRole('button', { name: 'Modifier : Responsable' })).toHaveFocus()
  })

  it('Échap referme l éditeur sans rien enregistrer', async () => {
    const { context: ctx, patch } = context({ assignee: SAM })
    renderRow(ctx)

    await userEvent.click(screen.getByRole('button', { name: 'Modifier : Responsable' }))
    await screen.findByRole('option', { name: /Sam Durand/ })
    await userEvent.keyboard('{Escape}')

    expect(patch).not.toHaveBeenCalled()
    expect(screen.queryByRole('textbox', { name: 'Responsable' })).toBeNull()
  })

  it('la touche i assigne, sauf pendant la frappe dans un champ', () => {
    const { context: ctx, patch } = context()
    renderRow(ctx)

    fireEvent.keyDown(window, { key: 'i' })
    expect(patch).toHaveBeenCalledTimes(1)

    const input = document.createElement('input')
    document.body.append(input)
    fireEvent.keyDown(input, { key: 'i' })
    expect(patch).toHaveBeenCalledTimes(1)
    input.remove()
  })

  it('la touche i ne fait rien en deuxième touche d une séquence g', () => {
    const { context: ctx, patch } = context()
    renderRow(ctx)

    fireEvent.keyDown(window, { key: 'g' })
    fireEvent.keyDown(window, { key: 'i' })

    expect(patch).not.toHaveBeenCalled()
  })

  it('la touche i ne fait rien quand les raccourcis sont coupés', () => {
    useDisplayStore.setState({ shortcutsEnabled: false })
    const { context: ctx, patch } = context()
    renderRow(ctx)

    fireEvent.keyDown(window, { key: 'i' })

    expect(patch).not.toHaveBeenCalled()
  })
})
