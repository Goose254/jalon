import { describe, expect, it } from 'vitest'

import { mondayOf, presetRange } from '@/pages/projects/reports/timeReport.utils'

describe('presetRange', () => {
  // Le jeudi 10 décembre 2026.
  const today = '2026-12-10'

  it.each([
    ['thisWeek', '2026-12-07', '2026-12-13'],
    ['lastWeek', '2026-11-30', '2026-12-06'],
    ['thisMonth', '2026-12-01', '2026-12-31'],
    ['lastMonth', '2026-11-01', '2026-11-30'],
    ['custom', '2026-12-07', '2026-12-13'],
  ] as const)('%s : du %s au %s', (preset, from, to) => {
    expect(presetRange(preset, today)).toEqual({ from, to })
  })

  it("passe l'année et février", () => {
    expect(presetRange('lastMonth', '2027-01-15')).toEqual({ from: '2026-12-01', to: '2026-12-31' })
    expect(presetRange('thisMonth', '2028-02-10')).toEqual({ from: '2028-02-01', to: '2028-02-29' })
    expect(presetRange('lastWeek', '2027-01-04')).toEqual({ from: '2026-12-28', to: '2027-01-03' })
  })

  it('le lundi est son propre lundi, le dimanche rend celui de la veille de six jours', () => {
    expect(mondayOf('2026-12-07')).toBe('2026-12-07')
    expect(mondayOf('2026-12-13')).toBe('2026-12-07')
  })
})
