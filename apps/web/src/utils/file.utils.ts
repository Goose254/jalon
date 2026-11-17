const KIB: number = 1024

const sizeFormat: Intl.NumberFormat = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 })

/** Taille d'un fichier en toutes lettres courtes : « 512 o », « 3,4 Ko », « 12 Mo ». */
export const formatFileSize = (bytes: number): string => {
  if (bytes < KIB) {
    return `${bytes} o`
  }
  if (bytes < KIB * KIB) {
    return `${sizeFormat.format(bytes / KIB)} Ko`
  }
  if (bytes < KIB * KIB * KIB) {
    return `${sizeFormat.format(bytes / (KIB * KIB))} Mo`
  }

  return `${sizeFormat.format(bytes / (KIB * KIB * KIB))} Go`
}
