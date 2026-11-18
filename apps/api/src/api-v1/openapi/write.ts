// -- Imports bibliothèques --
import { writeFile } from 'node:fs/promises'

// -- Imports internes --
import { renderOpenApi } from './openapi.render.js'

/** Écrit `docs/api/openapi.json` (`pnpm --filter @jalon/api openapi`). */
const target = new URL('../../../../../docs/api/openapi.json', import.meta.url)

await writeFile(target, await renderOpenApi())
console.log(`Écrit : ${target.pathname}`)
