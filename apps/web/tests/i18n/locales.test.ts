import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

/*
 * Garde des traductions : chaque espace de noms existe dans chaque langue avec les mêmes clés, les mêmes variables et
 * les mêmes balises, sans texte vide ni texte anglais resté en français.
 */

const LOCALES: string = join(import.meta.dirname, '../../src/i18n/locales')
const REFERENCE: string = 'fr'
const LANGUAGES: readonly string[] = ['en']
const PLURAL: RegExp = /^(.*)_(zero|one|two|few|many|other)$/

/**
 * Un texte d'un ou deux mots identique dans les deux langues est le plus souvent un mot commun (« Action »,
 * « Permissions ») : seul un texte plus long resté identique trahit un oubli. Ceux-ci sont identiques à dessein.
 */
const SAME_IN_BOTH: ReadonlySet<string> = new Set<string>([])

/** Nombre de mots d'un texte séparés par des espaces, hors variables et balises : une adresse compte pour un. */
const wordCount = (text: string): number =>
  text
    .replace(/\{\{[^}]*\}\}/g, ' ')
    .replace(/<[^>]*>/g, ' ')
    .split(/\s+/)
    .filter((word: string): boolean => /\p{L}/u.test(word)).length

const namespaces = (language: string): string[] =>
  readdirSync(join(LOCALES, language))
    .filter((name: string): boolean => name.endsWith('.json'))
    .map((name: string): string => name.slice(0, -'.json'.length))
    .sort()

const read = (language: string, namespace: string): unknown =>
  JSON.parse(readFileSync(join(LOCALES, language, `${namespace}.json`), 'utf8'))

/** Chaque texte par chemin pointé. */
const flatten = (node: unknown, path: string = ''): Map<string, string> => {
  const entries: Map<string, string> = new Map()
  if (typeof node === 'string') {
    entries.set(path, node)

    return entries
  }
  for (const [key, child] of Object.entries(node as Record<string, unknown>)) {
    for (const [childPath, text] of flatten(child, path === '' ? key : `${path}.${key}`)) {
      entries.set(childPath, text)
    }
  }

  return entries
}

/** Les clés groupées : une clé simple seule, une famille de pluriel sous sa base avec ses formes. */
const families = (entries: Map<string, string>): Map<string, Map<string, string>> => {
  const grouped: Map<string, Map<string, string>> = new Map()
  for (const [key, text] of entries) {
    const match: RegExpExecArray | null = PLURAL.exec(key)
    const base: string = match === null ? key : `${match[1] ?? ''}_#`
    const form: string = match === null ? '' : (match[2] ?? '')
    grouped.set(base, (grouped.get(base) ?? new Map()).set(form, text))
  }

  return grouped
}

const variables = (texts: Iterable<string>): string[] =>
  [
    ...new Set(
      [...texts].flatMap((text: string): string[] =>
        [...text.matchAll(/\{\{\s*([\w.]+)[^}]*\}\}/g)].map(
          (match: RegExpMatchArray) => match[1] ?? '',
        ),
      ),
    ),
  ].sort()

const tags = (texts: Iterable<string>): string[] =>
  [
    ...new Set(
      [...texts].flatMap((text: string): string[] =>
        [...text.matchAll(/<\/?[\w]+\s*\/?>/g)].map(String),
      ),
    ),
  ].sort()

/** Formes qu'une langue exige : celles de ses règles de pluriel, et `zero` quand la référence en a une. */
const requiredForms = (language: string, reference: ReadonlySet<string>): string[] => [
  ...new Intl.PluralRules(language).resolvedOptions().pluralCategories,
  ...(reference.has('zero') ? ['zero'] : []),
]

describe('traductions', () => {
  for (const language of LANGUAGES) {
    it(`${language} : un fichier pour chaque espace de noms du français`, () => {
      expect(namespaces(language)).toEqual(namespaces(REFERENCE))
    })

    for (const namespace of namespaces(REFERENCE)) {
      describe(`${language}/${namespace}`, () => {
        const load = (): {
          reference: Map<string, Map<string, string>>
          target: Map<string, Map<string, string>>
        } => ({
          reference: families(flatten(read(REFERENCE, namespace))),
          target: families(flatten(read(language, namespace))),
        })

        it('a les mêmes clés, avec les formes de pluriel que la langue demande', () => {
          const { reference, target } = load()

          expect([...target.keys()].sort()).toEqual([...reference.keys()].sort())
          for (const [base, forms] of reference) {
            if (!base.endsWith('_#')) {
              continue
            }
            const expected: string[] = requiredForms(language, new Set(forms.keys()))
            expect([...(target.get(base)?.keys() ?? [])].sort(), base).toEqual(
              [...new Set(expected)].sort(),
            )
          }
        })

        it('a les mêmes variables et les mêmes balises, et aucun texte vide', () => {
          const { reference, target } = load()

          for (const [base, forms] of reference) {
            const translated: Map<string, string> = target.get(base) ?? new Map()
            expect(variables(translated.values()), base).toEqual(variables(forms.values()))
            expect(tags(translated.values()), base).toEqual(tags(forms.values()))
            for (const text of translated.values()) {
              expect(text.trim(), base).not.toBe('')
            }
          }
        })

        it("n'a aucun texte resté en français, hors des mots communs aux deux langues", () => {
          const reference: Map<string, string> = flatten(read(REFERENCE, namespace))
          const untranslated: string[] = [...flatten(read(language, namespace))]
            .filter(
              ([key, text]: [string, string]): boolean =>
                text === reference.get(key) && wordCount(text) >= 3 && !SAME_IN_BOTH.has(text),
            )
            .map(([key, text]: [string, string]): string => `${key}: ${text}`)

          expect(untranslated).toEqual([])
        })
      })
    }
  }
})
