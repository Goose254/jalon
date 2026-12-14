import { afterEach, describe, expect, it } from 'vitest'

import { formatNumber } from '@/components/ui/molecules/charts/chart.utils'
import { formatPoints } from '@/pages/projects/tickets/shared/points.utils'
import { formatCalendarDate, formatFullDate, formatWeekday } from '@/utils/calendarDate.utils'
import {
  formatDateTime,
  formatLongDate,
  formatRelative,
  setPreferredDateFormat,
} from '@/utils/date.utils'
import { formatFileSize } from '@/utils/file.utils'
import {
  byLocale,
  compareText,
  formatLocale,
  lowerText,
  setFormatLanguage,
} from '@/utils/locale.utils'

const NOW: Date = new Date(2026, 10, 16, 14, 30)
// Intl sépare le nombre de l'unité par une espace insécable : le texte est comparé avec des espaces simples.
const plain = (text: string): string => text.replace(/\s/g, ' ')
const at = (day: number, hour: number, minute: number): string =>
  new Date(2026, 10, day, hour, minute).toISOString()

afterEach(() => {
  setFormatLanguage('fr')
  setPreferredDateFormat(undefined)
})

describe('locale des formats', () => {
  it("suit la langue affichée : fr-FR, ou en-GB pour l'anglais", () => {
    expect(formatLocale()).toBe('fr-FR')
    setFormatLanguage('en')
    expect(formatLocale()).toBe('en-GB')
  })

  it('reconstruit un formateur gardé seulement quand la langue change', () => {
    let built: number = 0
    const format: () => string = byLocale((locale: string): string => {
      built += 1

      return locale
    })

    expect([format(), format()]).toEqual(['fr-FR', 'fr-FR'])
    setFormatLanguage('en')
    expect(format()).toBe('en-GB')
    expect(built).toBe(2)
  })

  it('écrit les dates en anglais jour avant mois, sur 24 h', () => {
    setFormatLanguage('en')

    expect(plain(formatDateTime(at(16, 21, 12)))).toBe('16/11/2026, 21:12')
    expect(formatLongDate(at(3, 9, 0))).toBe('3 November 2026')
    expect(formatCalendarDate('2026-12-03', 'medium')).toBe('3 Dec 2026')
    expect(formatFullDate('2026-12-10')).toBe('Thursday, 10 December 2026')
    expect(formatWeekday('2026-12-07')).toBe('Mon')
    expect(plain(formatRelative(at(15, 18, 12), NOW))).toBe('yesterday, 18:12')
    expect(formatRelative(at(13, 9, 0), NOW)).toBe('3 days ago')
  })

  it('garde le format de date choisi par la personne, dans chaque langue', () => {
    setPreferredDateFormat('short')

    expect(formatLongDate(at(3, 9, 0))).toBe('03/11/2026')
    setFormatLanguage('en')
    expect(formatLongDate(at(3, 9, 0))).toBe('03/11/2026')
    setPreferredDateFormat('medium')
    expect(formatLongDate(at(3, 9, 0))).toBe('3 Nov 2026')
  })

  it('écrit les nombres, les points et les tailles de fichier dans chaque langue', () => {
    expect(formatNumber(1234.5)).toMatch(/^1\s234,5$/)
    expect(formatPoints(2.5)).toBe('2,5')
    expect(formatFileSize(3.4 * 1024)).toBe('3,4 Ko')
    setFormatLanguage('en')
    expect(formatNumber(1234.5)).toBe('1,234.5')
    expect(formatPoints(2.5)).toBe('2.5')
  })

  it('compare et met en minuscules selon la langue affichée', () => {
    expect(['été', 'Zèbre', 'arbre'].sort(compareText)).toEqual(['arbre', 'été', 'Zèbre'])
    expect(compareText('ticket 10', 'ticket 9', { numeric: true })).toBeGreaterThan(0)
    expect(lowerText('ÉTÉ')).toBe('été')
  })
})
