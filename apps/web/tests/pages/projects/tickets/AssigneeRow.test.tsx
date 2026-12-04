import { fireEvent, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AssigneeRow } from '@/pages/projects/tickets/view/side/AssigneeRow'
import type { TicketContext } from '@/pages/projects/tickets/view/view.types'
import { useAuthStore } from '@/store/useAuthStore'
import { useDisplayStore } from '@/store/useDisplayStore'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const ADA = { id: 'u1', displayName: 'Ada Admin' }
const SAM = { id: 'u2', displayName: 'Sam Durand' }

const context = (
  over: { assignee?: typeof ADA | null; assign?: boolean; people?: (typeof ADA)[] } = {},
): { context: TicketContext; patch: ReturnType<typeof vi.fn> } => {
  const patch = vi.fn(async (): Promise<boolean> => true)

  return {
    patch,
    context: {
      issue: { id: 'i1', assignee: over.assignee ?? null },
      access: { assign: over.assign ?? true },
      editing: { patch, saving: false },
      people: over.people ?? [ADA, SAM],
    } as unknown as TicketContext,
  }
}

const renderRow = (ctx: TicketContext): void => {
  renderWithProviders(
    <dl>
      <AssigneeRow context={ctx} />
    </dl>,
  )
}

beforeEach(() => {
  useAuthStore.setState({
    user: { id: 'u1', email: 'ada@example.com', displayName: 'Ada Admin' } as never,
  })
  useDisplayStore.setState({ shortcutsEnabled: true })
})

afterEach(() => {
  useAuthStore.setState({ user: null })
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

  it('ne s affiche pas quand la personne n est pas désignable', () => {
    renderRow(context({ people: [SAM] }).context)

    expect(screen.queryByRole('button', { name: "M'assigner" })).toBeNull()
  })

  it('ne s affiche pas sans le droit d assigner', () => {
    renderRow(context({ assign: false }).context)

    expect(screen.queryByRole('button', { name: "M'assigner" })).toBeNull()
  })

  it('épingle l option en tête de liste, choisie au clavier', async () => {
    const { context: ctx, patch } = context({ assignee: SAM })
    renderRow(ctx)

    await userEvent.click(screen.getByRole('button', { name: 'Modifier : Responsable' }))
    const select = screen.getByRole('combobox', { name: 'Responsable' })
    const options = screen.getAllByRole('option')
    expect(options[0]).toHaveTextContent("M'assigner : Ada Admin (moi)")

    await userEvent.selectOptions(select, options[0] as HTMLOptionElement)
    await userEvent.keyboard('{Enter}')

    expect(patch).toHaveBeenCalledWith({ assigneeId: 'u1' })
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

  it('la touche i ne fait rien quand les raccourcis sont coupés', () => {
    useDisplayStore.setState({ shortcutsEnabled: false })
    const { context: ctx, patch } = context()
    renderRow(ctx)

    fireEvent.keyDown(window, { key: 'i' })

    expect(patch).not.toHaveBeenCalled()
  })
})
