import { describe, expect, it } from 'vitest'

import { escapeText, foldLine, writeIcs } from '../../../src/calendar/ics.js'

const NOW = new Date('2026-12-11T09:30:15.000Z')

describe('écriture iCalendar', () => {
  it('échappe la barre oblique inverse, le point-virgule, la virgule et les sauts de ligne', () => {
    expect(escapeText('a\\b;c,d\r\ne\nf\rg')).toBe('a\\\\b\\;c\\,d\\ne\\nf\\ng')
  })

  it('laisse une ligne de 75 octets entière et replie la suivante', () => {
    const exact = 'x'.repeat(75)

    expect(foldLine(exact)).toBe(exact)
    expect(foldLine(`${exact}y`)).toBe(`${exact}\r\n y`)
  })

  it('replie sans couper un caractère sur plusieurs octets, chaque ligne à 75 octets au plus', () => {
    const line = `SUMMARY:${'é漢\u{1F4C5}'.repeat(40)}`

    const folded = foldLine(line)
    const physical = folded.split('\r\n')

    expect(physical.length).toBeGreaterThan(1)
    for (const part of physical) {
      expect(Buffer.byteLength(part, 'utf8')).toBeLessThanOrEqual(75)
      expect(Buffer.from(part, 'utf8').toString('utf8')).toBe(part)
    }
    expect(folded.replaceAll('\r\n ', '')).toBe(line)
  })

  it('écrit des événements d une journée entière dont la fin est le lendemain du dernier jour', () => {
    const text = writeIcs(
      'Projet',
      [
        { uid: 'issue-1@exemple', summary: 'A-1 Un', start: '2028-02-29', end: '2028-02-29' },
        { uid: 'sprint-1@exemple', summary: 'Sprint', start: '2026-12-28', end: '2026-12-31' },
      ],
      NOW,
    )

    expect(text).toContain('DTSTART;VALUE=DATE:20280229\r\nDTEND;VALUE=DATE:20280301\r\n')
    expect(text).toContain('DTSTART;VALUE=DATE:20261228\r\nDTEND;VALUE=DATE:20270101\r\n')
    expect(text).toContain('DTSTAMP:20261211T093015Z\r\n')
    expect(text.split('\r\n').filter((line) => line === 'BEGIN:VEVENT')).toHaveLength(2)
  })
})
