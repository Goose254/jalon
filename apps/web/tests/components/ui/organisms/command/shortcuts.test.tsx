import { fireEvent, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  readShortcutsEnabled,
  writeShortcutsEnabled,
} from '@/components/ui/organisms/command/shortcutPreference'
import { usePageShortcut } from '@/components/ui/organisms/command/usePageShortcut'
import { useShortcuts, type ShortcutActions } from '@/components/ui/organisms/command/useShortcuts'
import { isTypingTarget } from '@/utils/typing.utils'

const actions = (): ShortcutActions => ({
  openPalette: vi.fn(),
  openHelp: vi.fn(),
  create: vi.fn(),
  goHome: vi.fn(),
  goProjects: vi.fn(),
  goMine: vi.fn(),
})

const press = (
  key: string,
  target: Element | Window = window,
  init: KeyboardEventInit = {},
): void => {
  fireEvent.keyDown(target, { key, ...init })
}

describe('raccourcis clavier', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
    document.body.innerHTML = ''
  })

  it('Ctrl ou Cmd + K ouvre la palette, même dans un champ de texte', () => {
    const handlers = actions()
    renderHook(() => useShortcuts(handlers, true))
    const input = document.body.appendChild(document.createElement('input'))

    press('k', window, { ctrlKey: true })
    press('K', input, { metaKey: true })

    expect(handlers.openPalette).toHaveBeenCalledTimes(2)
  })

  it('Ctrl + K ne prend pas la touche à un éditeur de texte riche', () => {
    const handlers = actions()
    renderHook(() => useShortcuts(handlers, true))
    const editor = document.body.appendChild(document.createElement('div'))
    editor.className = 'ProseMirror'

    press('k', editor, { ctrlKey: true })

    expect(handlers.openPalette).not.toHaveBeenCalled()
  })

  it("g puis a, p ou t naviguent ; c crée ; ? ouvre l'aide", () => {
    const handlers = actions()
    renderHook(() => useShortcuts(handlers, true))

    press('g')
    press('a')
    press('g')
    press('p')
    press('g')
    press('t')
    press('c')
    press('?')

    expect(handlers.goHome).toHaveBeenCalledTimes(1)
    expect(handlers.goProjects).toHaveBeenCalledTimes(1)
    expect(handlers.goMine).toHaveBeenCalledTimes(1)
    expect(handlers.create).toHaveBeenCalledTimes(1)
    expect(handlers.openHelp).toHaveBeenCalledTimes(1)
  })

  it('une séquence abandonnée, ou une autre touche après g, ne déclenche rien', () => {
    const handlers = actions()
    renderHook(() => useShortcuts(handlers, true))

    press('g')
    press('x')
    press('a')
    press('g')
    vi.advanceTimersByTime(2000)
    press('a')

    expect(handlers.goHome).not.toHaveBeenCalled()
  })

  it("une touche inscrite par la page se déclenche seule, jamais en deuxième touche d'une séquence g", () => {
    const handlers = actions()
    const assign = vi.fn()
    renderHook(() => useShortcuts(handlers, true))
    const page = renderHook(() => usePageShortcut('i', assign))

    press('g')
    press('i')
    expect(assign).not.toHaveBeenCalled()

    press('i')
    expect(assign).toHaveBeenCalledTimes(1)

    page.unmount()
    press('i')
    expect(assign).toHaveBeenCalledTimes(1)
  })

  it('une touche de page nulle ou coupée par l interrupteur ne fait rien', () => {
    const assign = vi.fn()
    renderHook(() => useShortcuts(actions(), false))
    renderHook(() => usePageShortcut('i', assign))
    renderHook(() => usePageShortcut('j', null))

    press('i')
    press('j')

    expect(assign).not.toHaveBeenCalled()
  })

  it.each(['input', 'textarea', 'select'])(
    'ne se déclenche jamais pendant la frappe dans un %s',
    (tag) => {
      const handlers = actions()
      renderHook(() => useShortcuts(handlers, true))
      const field = document.body.appendChild(document.createElement(tag))

      press('c', field)
      press('?', field)
      press('g', field)
      press('a', field)

      expect(handlers.create).not.toHaveBeenCalled()
      expect(handlers.openHelp).not.toHaveBeenCalled()
      expect(handlers.goHome).not.toHaveBeenCalled()
    },
  )

  it('ne se déclenche ni dans une zone éditable, ni dans une boîte de dialogue, ni dans un menu', () => {
    const handlers = actions()
    renderHook(() => useShortcuts(handlers, true))
    const editable = document.body.appendChild(document.createElement('div'))
    editable.setAttribute('contenteditable', 'true')
    Object.defineProperty(editable, 'isContentEditable', { value: true })
    const dialog = document.body.appendChild(document.createElement('div'))
    dialog.setAttribute('role', 'dialog')
    const inside = dialog.appendChild(document.createElement('button'))
    const menu = document.body.appendChild(document.createElement('div'))
    menu.setAttribute('role', 'menu')

    for (const target of [editable, inside, menu]) {
      press('c', target)
    }

    expect(handlers.create).not.toHaveBeenCalled()
  })

  it('une touche de modification laisse passer le raccourci du navigateur', () => {
    const handlers = actions()
    renderHook(() => useShortcuts(handlers, true))

    press('c', window, { ctrlKey: true })
    press('?', window, { altKey: true })

    expect(handlers.create).not.toHaveBeenCalled()
    expect(handlers.openHelp).not.toHaveBeenCalled()
  })

  it("désactivés, les raccourcis d'une touche se taisent mais Ctrl + K reste actif", () => {
    const handlers = actions()
    renderHook(() => useShortcuts(handlers, false))

    press('c')
    press('g')
    press('a')
    press('k', window, { ctrlKey: true })

    expect(handlers.create).not.toHaveBeenCalled()
    expect(handlers.goHome).not.toHaveBeenCalled()
    expect(handlers.openPalette).toHaveBeenCalledTimes(1)
  })
})

describe('interrupteur des raccourcis', () => {
  afterEach(() => {
    window.localStorage.clear()
  })

  it('actifs par défaut, coupés et rétablis sur ce navigateur', () => {
    expect(readShortcutsEnabled()).toBe(true)
    writeShortcutsEnabled(false)
    expect(readShortcutsEnabled()).toBe(false)
    writeShortcutsEnabled(true)
    expect(readShortcutsEnabled()).toBe(true)
  })

  it('un stockage refusé laisse les raccourcis actifs', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('bloqué')
    })

    expect(readShortcutsEnabled()).toBe(true)
    vi.restoreAllMocks()
  })
})

describe('élément de frappe', () => {
  it('reconnaît les champs, les zones éditables et les éditeurs, pas un bouton', () => {
    const button = document.createElement('button')
    const input = document.createElement('input')
    const editor = document.createElement('div')
    editor.className = 'ProseMirror'
    const child = editor.appendChild(document.createElement('p'))

    expect(isTypingTarget(button)).toBe(false)
    expect(isTypingTarget(input)).toBe(true)
    expect(isTypingTarget(child)).toBe(true)
    expect(isTypingTarget(null)).toBe(false)
  })
})
