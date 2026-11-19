import { describe, expect, it } from 'vitest'

import {
  ancestorIdsOf,
  groupByParent,
  isInside,
  lostKindsOf,
  moveOfDrop,
  positionOf,
  shiftOf,
} from '@/pages/spaces/tree/tree.utils'
import { ApiClientError } from '@/services/api/client'
import type { PageNode } from '@/types/spaces/spaces.types'

const node = (id: string, parentId: string | null, rank: string): PageNode => ({
  id,
  parentId,
  title: id,
  kind: 'page',
  icon: null,
  iconColor: null,
  rank,
  viewRestricted: false,
  editRestricted: false,
})

const NODES: PageNode[] = [
  node('b', null, 'b'),
  node('a', null, 'a'),
  node('a2', 'a', 'b'),
  node('a1', 'a', 'a'),
  node('a1x', 'a1', 'a'),
]
const BY_ID: Map<string, PageNode> = new Map(
  NODES.map((n: PageNode): [string, PageNode] => [n.id, n]),
)

describe('groupByParent', () => {
  it("groupe par parent dans l'ordre des rangs", () => {
    const groups = groupByParent(NODES)

    expect(groups.get(null)?.map((n: PageNode): string => n.id)).toEqual(['a', 'b'])
    expect(groups.get('a')?.map((n: PageNode): string => n.id)).toEqual(['a1', 'a2'])
  })
})

describe('ancêtres', () => {
  it('liste les ancêtres du plus proche au plus lointain', () => {
    expect(ancestorIdsOf(BY_ID, 'a1x')).toEqual(['a1', 'a'])
    expect(ancestorIdsOf(BY_ID, 'a')).toEqual([])
  })

  it('reconnaît une page et ses descendantes', () => {
    expect(isInside(BY_ID, 'a1x', 'a')).toBe(true)
    expect(isInside(BY_ID, 'a', 'a')).toBe(true)
    expect(isInside(BY_ID, 'b', 'a')).toBe(false)
  })
})

describe('positionOf', () => {
  it('place avant, dedans ou après selon la zone de la ligne', () => {
    expect(positionOf(102, 100, 40)).toBe('before')
    expect(positionOf(120, 100, 40)).toBe('inside')
    expect(positionOf(138, 100, 40)).toBe('after')
  })
})

describe('moveOfDrop', () => {
  it('dépose dedans comme dernière enfant, avant ou après comme sœur', () => {
    const target = node('t', 'p', 'a')

    expect(moveOfDrop('x', target, 'inside')).toEqual({
      pageId: 'x',
      parentId: 't',
      placement: { at: 'bottom' },
    })
    expect(moveOfDrop('x', target, 'before')).toEqual({
      pageId: 'x',
      parentId: 'p',
      placement: { before: 't' },
    })
    expect(moveOfDrop('x', target, 'after')).toEqual({
      pageId: 'x',
      parentId: 'p',
      placement: { after: 't' },
    })
  })
})

describe('shiftOf', () => {
  const siblings: PageNode[] = [node('a', null, 'a'), node('b', null, 'b'), node('c', null, 'c')]

  it("déplace d'un cran vers le haut ou le bas", () => {
    expect(shiftOf(siblings[1]!, siblings, -1)?.placement).toEqual({ before: 'a' })
    expect(shiftOf(siblings[1]!, siblings, 1)?.placement).toEqual({ after: 'c' })
  })

  it('ne propose rien au bord de la liste', () => {
    expect(shiftOf(siblings[0]!, siblings, -1)).toBeNull()
    expect(shiftOf(siblings[2]!, siblings, 1)).toBeNull()
  })
})

describe('lostKindsOf', () => {
  it('lit les natures nommées par le refus', () => {
    expect(
      lostKindsOf(
        new ApiClientError(409, '', { reason: 'page_restriction_lost', kinds: ['view', 'edit'] }),
      ),
    ).toEqual(['view', 'edit'])
    expect(lostKindsOf(new ApiClientError(409, '', { reason: 'x' }))).toEqual([])
    expect(lostKindsOf(null)).toEqual([])
  })
})
