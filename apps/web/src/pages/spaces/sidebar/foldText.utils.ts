/** Ramène un texte à des minuscules sans accents, pour comparer sans tenir compte de la casse ni des diacritiques. */
export const foldText = (text: string): string =>
  text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLocaleLowerCase('fr')
