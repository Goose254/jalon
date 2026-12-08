import { afterEach, describe, expect, it } from 'vitest'

import {
  RETURN_TO_MAX_LENGTH,
  RETURN_TO_TTL_MS,
  clearReturnTo,
  rememberReturnTo,
  safeReturnPath,
  takeReturnTo,
} from '@/utils/returnTo.utils'

const NOW = 1_800_000_000_000
const KEY = 'jalon.returnTo'

const at = (path: string): { pathname: string; search: string; hash: string } => {
  const url = new URL(path, window.location.origin)

  return { pathname: url.pathname, search: url.search, hash: url.hash }
}

const store = (value: unknown): void => {
  window.sessionStorage.setItem(KEY, JSON.stringify(value))
}

afterEach(() => {
  window.sessionStorage.clear()
})

describe('safeReturnPath', () => {
  it("garde un chemin de l'application, avec sa requête et son ancre", () => {
    expect(safeReturnPath('/projets/abc/tickets/12?onglet=1#commentaire-3')).toBe(
      '/projets/abc/tickets/12?onglet=1#commentaire-3',
    )
    expect(safeReturnPath('/compte/preferences')).toBe('/compte/preferences')
  })

  it.each([
    ['une adresse protocole-relative', '//evil.example/x'],
    ['une barre oblique inverse en tête', '/\\evil.example'],
    ['une barre oblique inverse plus loin', '/projets\\..\\evil'],
    ['une adresse absolue', 'https://evil.example/x'],
    ['une adresse absolue de la même origine', `${window.location.origin}/projets`],
    ['un schéma javascript', 'javascript:alert(1)'],
    ['un schéma data', 'data:text/html,x'],
    ['un chemin relatif', 'projets/abc'],
    ['une valeur vide', ''],
    ['un retour à la ligne', '/projets\n//evil.example'],
    ['une tabulation', '/\t/evil.example'],
    ['un caractère nul', '/projets\u0000'],
    ['un caractère de contrôle C1', '/projets\u0085'],
    ['des barres encodées', '/%2F%2Fevil.example'],
    ['une barre inverse encodée', '/%5Cevil.example'],
    ['un caractère de contrôle encodé', '/projets%0A'],
    ['un encodage invalide', '/projets/%E0%A4%A'],
    ['un point qui se replie en double barre', '/.//evil.example'],
  ])('refuse %s', (_label: string, value: string) => {
    expect(safeReturnPath(value)).toBeNull()
  })

  it.each([
    ['la connexion', '/connexion'],
    ['la connexion avec une issue du fournisseur', '/connexion?sso=refuse'],
    ['la connexion en capitales', '/CONNEXION'],
    ['la connexion encodée', '/%63onnexion'],
    ['la connexion avec une barre finale', '/connexion/'],
    ['une invitation', '/invitation/abc'],
    ["l'installation", '/installation'],
    ["le consentement d'un assistant", '/assistant/autoriser?demande=x'],
    ['le retour du fournisseur', '/api/auth/oidc/callback?code=x'],
    ["l'accueil", '/'],
  ])('refuse %s', (_label: string, value: string) => {
    expect(safeReturnPath(value)).toBeNull()
  })

  it('garde un chemin qui commence seulement comme un écran exclu', () => {
    expect(safeReturnPath('/connexions-du-projet')).toBe('/connexions-du-projet')
  })

  it('refuse une valeur trop longue ou qui n est pas un texte', () => {
    expect(safeReturnPath(`/${'a'.repeat(RETURN_TO_MAX_LENGTH)}`)).toBeNull()
    expect(safeReturnPath(`/${'a'.repeat(RETURN_TO_MAX_LENGTH - 1)}`)).not.toBeNull()
    expect(safeReturnPath(42)).toBeNull()
    expect(safeReturnPath(null)).toBeNull()
  })
})

describe('rememberReturnTo et takeReturnTo', () => {
  it('rend la page retenue une seule fois, au compte qui la quittait', () => {
    rememberReturnTo(at('/projets/abc/tickets/12?vue=1#c-3'), 'u1', NOW)

    expect(takeReturnTo('u1', NOW + 1000)).toBe('/projets/abc/tickets/12?vue=1#c-3')
    expect(takeReturnTo('u1', NOW + 2000)).toBeNull()
  })

  it("l'ignore et l'efface quand un autre compte se connecte", () => {
    rememberReturnTo(at('/projets/abc'), 'u1', NOW)

    expect(takeReturnTo('u2', NOW)).toBeNull()
    expect(window.sessionStorage.getItem(KEY)).toBeNull()
  })

  it('rend une page ouverte sans session à quiconque se connecte', () => {
    rememberReturnTo(at('/projets/abc'), undefined, NOW)

    expect(takeReturnTo('u2', NOW)).toBe('/projets/abc')
  })

  it('garde le compte déjà retenu quand la même page est réécrite sans compte', () => {
    rememberReturnTo(at('/projets/abc'), 'u1', NOW)
    rememberReturnTo(at('/projets/abc'), undefined, NOW)

    expect(takeReturnTo('u2', NOW)).toBeNull()
  })

  it("l'ignore passé le délai, ou datée dans le futur", () => {
    rememberReturnTo(at('/projets/abc'), 'u1', NOW)
    expect(takeReturnTo('u1', NOW + RETURN_TO_TTL_MS + 1)).toBeNull()

    rememberReturnTo(at('/projets/abc'), 'u1', NOW)
    expect(takeReturnTo('u1', NOW + RETURN_TO_TTL_MS)).toBe('/projets/abc')

    rememberReturnTo(at('/projets/abc'), 'u1', NOW + 60_000)
    expect(takeReturnTo('u1', NOW)).toBeNull()
  })

  it("ne retient jamais la connexion : être renvoyé d'elle n'écrase pas la page quittée", () => {
    rememberReturnTo(at('/projets/abc'), 'u1', NOW)
    rememberReturnTo(at('/connexion'), 'u1', NOW)

    expect(takeReturnTo('u1', NOW)).toBe('/projets/abc')
  })

  it('oublie la page retenue à la sortie', () => {
    rememberReturnTo(at('/projets/abc'), 'u1', NOW)
    clearReturnTo()

    expect(takeReturnTo('u1', NOW)).toBeNull()
  })

  it.each([
    ['protocole-relative', '//evil.example/x'],
    ['absolue', 'https://evil.example'],
    ['javascript', 'javascript:alert(1)'],
    ['barre inverse', '/\\evil.example'],
  ])('vérifie à la lecture une valeur forgée %s', (_label: string, path: string) => {
    store({ path, userId: null, at: NOW })

    expect(takeReturnTo('u1', NOW)).toBeNull()
    expect(window.sessionStorage.getItem(KEY)).toBeNull()
  })

  it.each([
    ['du texte libre', 'https://evil.example'],
    ['un objet sans date', { path: '/projets', userId: null }],
    ['un compte qui n est pas un texte', { path: '/projets', userId: 7, at: NOW }],
    ['un chemin qui n est pas un texte', { path: ['/projets'], userId: null, at: NOW }],
  ])('ignore une entrée mal formée : %s', (_label: string, value: unknown) => {
    window.sessionStorage.setItem(KEY, typeof value === 'string' ? value : JSON.stringify(value))

    expect(takeReturnTo('u1', NOW)).toBeNull()
  })
})
