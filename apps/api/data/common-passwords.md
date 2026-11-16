# Liste de mots de passe courants

`common-passwords.txt` contient un mot de passe par ligne, en minuscules, trié, 12 à 200 caractères ASCII : les mots de
passe plus courts sont déjà refusés par la règle de longueur minimale.

Source : `Passwords/Common-Credentials/Pwdb_top-1000000.txt` du dépôt SecLists (Daniel Miessler), licence MIT, copyright
2018 Daniel Miessler. Extraction : les 300 000 premières lignes, filtrées sur la longueur et le jeu de caractères, mises
en minuscules et dédoublonnées. La comparaison de l'API se fait aussi en minuscules.
