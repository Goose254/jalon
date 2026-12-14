/* Pose la taille du texte et la densité gardées sur ce navigateur avant le premier affichage, pour éviter un saut. */
try {
  var stored = JSON.parse(window.localStorage.getItem('jalon-display') || '{}')
  if (typeof stored.text === 'number' && stored.text > 0 && stored.text < 3) {
    document.documentElement.style.setProperty('--jl-text-scale', String(stored.text))
  }
  if (typeof stored.space === 'number' && stored.space > 0 && stored.space < 3) {
    document.documentElement.style.setProperty('--jl-space-scale', String(stored.space))
  }
} catch (error) {
  // Stockage indisponible : les valeurs d'origine restent.
}

/* Pose le thème choisi sur ce navigateur, pour que le fond d'avant chargement soit déjà le bon. */
try {
  var scheme = window.localStorage.getItem('jalon-color-scheme')
  if (scheme === 'light' || scheme === 'dark') {
    document.documentElement.setAttribute('data-boot-scheme', scheme)
  }
} catch (error) {
  // Stockage indisponible : le thème du système s'applique.
}

/* Pose la langue gardée sur ce navigateur, pour que la page se déclare dans la bonne langue dès le chargement. */
try {
  var language = window.localStorage.getItem('jalon-language')
  if (language === 'fr' || language === 'en') {
    document.documentElement.setAttribute('lang', language)
  }
} catch (error) {
  // Stockage indisponible : la page reste déclarée en français jusqu'au chargement.
}
