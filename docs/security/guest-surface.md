<!--
  Registre de la surface invitée : lu par un test (apps/api/test/api/guest-register.test.ts).
  Forme à conserver : sous le titre "Surface active", un tableau Markdown dont la première colonne est l'identifiant
  (GST-nn), la deuxième la méthode et la troisième le chemin. Les lignes doivent être exactement les routes marquées
  `@GuestAllowed('GST-nn')` du code, identifiant compris ; un identifiant ne porte qu'une route.
-->

# Surface invitée

Un compte invité est refusé (403) sur toute route de l'API, quel que soit son marqueur, sauf sur les routes listées
ici, qui portent en plus de `@Authenticated()` le marqueur `@GuestAllowed('GST-nn')`. Le modèle complet est décrit dans
[guest-access.md](guest-access.md). Ajouter une ligne demande la même revue qu'une ouverture du registre d'exposition :
ce que la route renvoie, et pourquoi un invité en a besoin.

## Surface active

| Id     | Méthode | Route                                   | Ce qu'elle renvoie                                                                                                             | Pourquoi un invité en a besoin                        |
| ------ | ------- | --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------- |
| GST-01 | POST    | /api/auth/logout                        | Rien (204) ; ferme la session courante                                                                                         | Se déconnecter                                        |
| GST-02 | GET     | /api/account/security                   | Les facteurs du compte (mot de passe défini, TOTP, nombre de codes de secours) et la règle de mot de passe                     | Afficher l'écran de sécurité de son compte            |
| GST-03 | POST    | /api/account/password                   | Rien (204) ; change le mot de passe après le mot de passe actuel, ferme les autres sessions                                    | Changer son mot de passe                              |
| GST-04 | POST    | /api/account/totp/start                 | Le secret et l'adresse `otpauth` d'un nouveau TOTP, après le mot de passe actuel                                               | Remplacer son second facteur                          |
| GST-05 | POST    | /api/account/totp/confirm               | Rien (204) ; active le nouveau TOTP après un code valide                                                                       | Remplacer son second facteur                          |
| GST-06 | POST    | /api/account/recovery-codes/regenerate  | De nouveaux codes de secours, une seule fois, après le mot de passe actuel                                                     | Garder un moyen de secours                            |
| GST-07 | GET     | /api/account/sessions                   | Ses propres sessions : appareil, adresse, dates                                                                                | Voir où il est connecté                               |
| GST-08 | POST    | /api/account/sessions/revoke-others     | Le nombre de sessions fermées                                                                                                  | Chasser un intrus                                     |
| GST-09 | DELETE  | /api/account/sessions/:ref              | Rien (204) ; ferme une de ses sessions                                                                                         | Fermer une session oubliée                            |
| GST-10 | GET     | /api/guest/me                           | Son nom, son adresse, sa langue, son choix de recevoir des courriels, `kind: guest`                                            | Afficher son compte, choisir la langue de l'interface |
| GST-11 | PATCH   | /api/guest/me                           | La même vue, après le changement de langue ou du choix des courriels                                                           | Changer sa langue, couper les courriels               |
| GST-12 | GET     | /api/guest/items                        | Ses partages vivants : genre, clé du ticket, titre, nom du projet ou de l'espace, niveau, date de mise à jour (200 au plus)    | La liste « Partagé avec vous »                        |
| GST-13 | GET     | /api/guest/tickets/:shareId             | Le ticket partagé, liste fermée de champs (voir guest-access.md)                                                               | Lire le ticket partagé                                |
| GST-14 | GET     | /api/guest/tickets/:shareId/comments    | Ses propres commentaires et ceux que l'équipe a rendus visibles (jamais ceux d'un autre invité) : auteur, origine, texte, date | Suivre l'échange sur le ticket                        |
| GST-15 | POST    | /api/guest/tickets/:shareId/comments    | Le commentaire créé ; niveau `comment` exigé, texte seul, débit limité                                                         | Répondre à l'équipe                                   |
| GST-16 | GET     | /api/guest/pages/:shareId               | La page partagée : titre, contenu enregistré, date de mise à jour, nom de l'espace                                             | Lire la page partagée                                 |
| GST-17 | GET     | /api/guest/pages/:shareId/files/:fileId | Une image raster que la page partagée montre, avec les en-têtes des pièces jointes                                             | Afficher les images de la page                        |

## Ce qui reste fermé aux invités

Tout le reste, notamment : `/api/auth/me` (l'interface invitée lit `/api/guest/me`), les préférences et l'avatar du
compte des membres, le changement d'adresse, la suppression du TOTP, les clés d'accès, le centre de notifications,
l'annuaire, la recherche, les filtres, les calendriers, l'API publique `/api/v1` (jetons de comptes de service seulement),
le serveur MCP et le consentement OAuth des assistants (personnes seulement), et la WebSocket de co-édition (la session
d'un invité n'y ouvre rien).
