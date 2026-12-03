/**
 * Vrai pour un élément où la frappe écrit du texte ou pilote un composant : champ, liste, éditeur, boîte de dialogue
 * ou menu ouverts. Un raccourci d'une touche ne doit jamais s'y déclencher.
 */
export const isTypingTarget = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement &&
  (target.isContentEditable ||
    ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) ||
    target.closest('[role="dialog"], [role="menu"], .ProseMirror') !== null)
