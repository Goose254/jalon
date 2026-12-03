import { type Page } from '@playwright/test'

/** Dossier des captures : renseigné seulement quand on veut garder des images de l'écran essayé. */
const EVIDENCE_DIR: string | undefined = process.env['VISUAL_DIR']

/** Garde une capture de la page sous le nom donné ; sans dossier configuré, ne fait rien. */
export const snap = async (page: Page, name: string): Promise<void> => {
  if (EVIDENCE_DIR !== undefined && EVIDENCE_DIR !== '') {
    await page.screenshot({ path: `${EVIDENCE_DIR}/${name}.png` })
  }
}
