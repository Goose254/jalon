import type { Document } from '@jalon/editor'
import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { RichTextView } from '@/components/ui/organisms/editor/RichTextView'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const doc = (content: unknown[]): Document => ({ type: 'doc', content }) as Document

describe('RichTextView', () => {
  it('rend les blocs, les marques, les mentions par leur nom et les références en liens courts', () => {
    const { container } = renderWithProviders(
      <RichTextView
        document={doc([
          { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Titre' }] },
          {
            type: 'paragraph',
            content: [
              { type: 'text', text: 'gras', marks: [{ type: 'bold' }] },
              { type: 'text', text: ' et ' },
              {
                type: 'mention',
                attrs: { userId: '20000000-0000-4000-8000-000000000002', label: 'Sam Durand' },
              },
              { type: 'text', text: ' voir ' },
              { type: 'issueRef', attrs: { key: 'ALP-12' } },
              { type: 'hardBreak' },
            ],
          },
          {
            type: 'taskList',
            content: [
              {
                type: 'taskItem',
                attrs: { checked: true },
                content: [{ type: 'paragraph', content: [{ type: 'text', text: 'fait' }] }],
              },
            ],
          },
          { type: 'codeBlock', content: [{ type: 'text', text: 'const a = 1' }] },
          { type: 'horizontalRule' },
        ])}
      />,
    )

    expect(screen.getByRole('heading', { level: 3, name: 'Titre' })).toBeInTheDocument()
    expect(container.querySelector('strong')).toHaveTextContent('gras')
    expect(screen.getByText('@Sam Durand')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'ALP-12' })).toHaveAttribute('href', '/t/ALP-12')
    expect(screen.getByRole('checkbox')).toBeChecked()
    expect(container.querySelector('pre code')).toHaveTextContent('const a = 1')
    expect(container.querySelector('hr')).not.toBeNull()
  })

  it("pose rel et target sur un lien sûr et ne rend qu'un texte pour une adresse dangereuse", () => {
    const { container } = renderWithProviders(
      <RichTextView
        document={doc([
          {
            type: 'paragraph',
            content: [
              {
                type: 'text',
                text: 'sûr',
                marks: [{ type: 'link', attrs: { href: 'https://example.com/a' } }],
              },
              {
                type: 'text',
                text: 'piège',
                marks: [{ type: 'link', attrs: { href: 'javascript:alert(1)' } }],
              },
              {
                type: 'text',
                text: 'mail',
                marks: [{ type: 'link', attrs: { href: 'mailto:ada@example.com' } }],
              },
            ],
          },
        ])}
      />,
    )

    const links = container.querySelectorAll('a')
    expect(links).toHaveLength(2)
    expect(links[0]).toHaveAttribute('rel', 'noopener noreferrer')
    expect(links[0]).toHaveAttribute('target', '_blank')
    expect(container.textContent).toContain('piège')
    expect(container.innerHTML).not.toContain('javascript:')
  })

  it('ne rend jamais de HTML brut venu des données', () => {
    const { container } = renderWithProviders(
      <RichTextView
        document={doc([
          {
            type: 'paragraph',
            content: [
              { type: 'text', text: '<img src=x onerror=alert(1)><script>alert(2)</script>' },
            ],
          },
        ])}
      />,
    )

    expect(container.querySelector('img')).toBeNull()
    expect(container.querySelector('script')).toBeNull()
    expect(container.textContent).toContain('<img src=x onerror=alert(1)>')
  })
})
