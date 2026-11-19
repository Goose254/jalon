// Refuse un build de production qui embarque la connexion de co-édition simulée des essais de navigateur.
import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..', 'dist')
const MARKERS = ['__JALON_FAKE_COLLAB__', '__jalonCollab']

const filesOf = (directory) =>
  readdirSync(directory, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? filesOf(join(directory, entry.name)) : [join(directory, entry.name)],
  )

const offenders = filesOf(root)
  .filter((file) => /\.(js|mjs|css|html|map)$/.test(file))
  .flatMap((file) => {
    const text = readFileSync(file, 'utf8')

    return MARKERS.filter((marker) => text.includes(marker)).map((marker) => `${file} : ${marker}`)
  })

if (offenders.length > 0) {
  console.error('Le build de production contient la co-édition simulée :')
  offenders.forEach((line) => console.error(`  ${line}`))
  process.exit(1)
}
console.log('Build de production : aucune trace de la co-édition simulée.')
