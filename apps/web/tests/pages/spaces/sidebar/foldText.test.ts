import { describe, expect, it } from 'vitest'

import { foldText } from '@/pages/spaces/sidebar/foldText.utils'

describe('foldText', () => {
  it('ôte les accents et la casse pour comparer un titre à une saisie', () => {
    expect(foldText('Procédures À RELIRE')).toBe('procedures a relire')
    expect(foldText('Écriture')).toContain('ecriture')
    expect(foldText('œuvre')).toBe('œuvre')
  })
})
