// -- Imports bibliothèques --
import { ConflictException } from '@nestjs/common'

/** Motifs de refus d'une écriture incompatible avec l'état des données ; l'interface s'y réfère par le code. */
const CONFLICTS = {
  last_admin: 'Le dernier administrateur ne peut pas être retiré.',
  role_in_use: 'Ce rôle est encore accordé.',
  system_role: 'Un rôle système ne se modifie pas.',
  inactive_user: "Ce compte n'est pas actif.",
  already_granted: 'Ce rôle est déjà accordé.',
  already_member: 'Ce compte est déjà membre.',
  key_taken: 'Cette clé est déjà utilisée par un projet ou un espace.',
  name_taken: 'Ce nom est déjà utilisé.',
  stale: 'Le ticket a changé depuis sa lecture.',
  transition_not_allowed: "Cette transition n'est pas possible depuis le statut actuel.",
  status_in_use: 'Des tickets sont encore dans ce statut : indiquer un statut de destination.',
  last_status: 'Le dernier statut du projet ne peut pas être supprimé.',
  last_done_status:
    'Le dernier statut de la catégorie terminée ne peut pas être supprimé ni changé de catégorie.',
  type_in_use: 'Des tickets ont encore ce type.',
  invalid_parent:
    "Ce ticket ne peut pas être le parent : il faut un epic du projet qui n'a pas de parent.",
  epic_has_children: 'Ce ticket a des enfants : son type doit rester un epic.',
  attachment_limit: 'Ce ticket a déjà le nombre maximal de pièces jointes.',
  link_exists: 'Ces tickets sont déjà liés par ce type de lien.',
  field_in_use: 'Des tickets portent encore une valeur pour ce champ.',
  option_in_use: 'Des tickets ont encore choisi cette option.',
  limit_reached: "Le nombre maximal de champs ou d'options actifs est atteint.",
  filter_limit: 'Le nombre maximal de filtres enregistrés est atteint.',
  required_field_missing: "Des champs obligatoires du nouveau type n'ont pas de valeur.",
  sprints_disabled: 'Les sprints ne sont pas activés sur ce projet.',
  sprints_in_use: 'Un sprint est actif ou des tickets sont dans un sprint planifié.',
  sprint_closed: 'Un sprint clos ne change plus.',
  sprint_not_planned: "Ce sprint n'est pas planifié.",
  sprint_not_active: "Ce sprint n'est pas actif.",
  sprint_not_closed: "Ce sprint n'est pas clos : il n'a pas encore de rapport.",
  sprint_already_active: 'Un sprint est déjà actif sur ce projet.',
  invalid_destination:
    'Les tickets non terminés vont au backlog ou dans un sprint planifié du même projet.',
  epic_in_sprint: 'Un epic ne se met pas dans un sprint.',
  version_in_use: 'Des tickets sont encore dans cette version.',
  version_archived: 'Une version archivée ne reçoit plus de ticket.',
  version_state: "Cette version n'est pas dans un état qui permet cette action.",
  unfinished_tickets: "Des tickets ne sont pas terminés : indiquer ce qu'il en advient.",
  connection_in_use: 'Des projets sont encore reliés à cette connexion GitLab.',
  gitlab_link_exists: 'Ce projet GitLab est déjà relié à ce projet.',
  gitlab_project_not_found: "Ce projet GitLab n'existe pas ou le jeton n'y a pas accès.",
  hook_forbidden: "Le jeton n'a pas le droit de gérer les webhooks de ce projet GitLab.",
  hook_url_rejected: "GitLab a refusé l'adresse du webhook.",
  app_origin_unreachable:
    "GitLab ne peut pas appeler l'adresse de cette instance : elle est locale.",
  webhook_exists: 'Ce lien reçoit déjà ses événements par webhook.',
  link_disabled: 'Ce lien est désactivé.',
  link_required: 'Plusieurs liens sont actifs : indiquer lequel utiliser.',
  no_link: "Ce projet n'a aucun lien GitLab actif.",
  branch_exists: 'Cette branche existe déjà.',
  branch_missing: "Cette branche n'existe pas dans GitLab.",
  ref_not_found: "La référence de départ n'existe pas dans GitLab.",
  merge_request_exists: 'Une demande de fusion existe déjà pour cette branche.',
  merge_request_rejected: 'GitLab a refusé la demande de fusion.',
  automation_invalid: "Cette règle n'est pas valide pour ce projet.",
  event_not_dead: "Cet événement n'est pas abandonné.",
  page_has_children: 'Cette page a des sous-pages : les archiver avec elle ou les déplacer.',
  page_subtree_protected:
    'Des pages situées en dessous sont protégées : cet ensemble ne peut pas être archivé.',
  page_cycle: 'Une page ne se déplace ni sous elle-même ni sous un de ses descendants.',
  page_restriction_lost:
    'Ce déplacement retire des restrictions héritées : confirmer pour les lever.',
  page_restriction_unreadable:
    "Des restrictions de ces pages ne listent personne qui lise l'espace de destination.",
  page_not_archived: "Cette page n'est pas archivée.",
  page_parent_archived: "Le parent de cette page est archivé : le restaurer d'abord.",
  page_is_folder: "Un dossier n'a pas de contenu : cette action concerne une page.",
  page_not_empty:
    'Cette page a du contenu, des commentaires, des pièces jointes ou des versions : elle ne devient pas un dossier.',
  relation_exists: 'Ces éléments sont déjà liés.',
  page_stale: 'Cette page a changé depuis sa lecture.',
  space_archived: 'Cet espace est archivé : ses pages ne se modifient plus.',
  restriction_empty: 'Une restriction garde au moins un compte actif.',
  restriction_lockout: 'La personne qui restreint la lecture reste sur la liste.',
  content_flagged: "Le contenu actuel de cette page n'est pas un document valide.",
  version_invalid: "Cette version n'est pas un document valide : elle ne se reprend pas.",
  attachment_in_use:
    "Cette pièce jointe est affichée dans le contenu de la page : la retirer d'abord.",
  page_attachment_limit: 'Cette page a déjà le nombre maximal de pièces jointes.',
  tokens_active:
    'Ce compte de service a encore des jetons actifs : les révoquer, ou forcer la suppression.',
  idempotency_key_reused: "Cette clé d'idempotence a déjà servi pour une autre requête.",
  idempotency_in_progress: "Une requête avec cette clé d'idempotence est encore en cours.",
  destination_exists: 'Cet hôte est déjà dans la liste des destinations.',
  webhook_limit: 'Le nombre maximal de webhooks du projet est atteint.',
  delivery_not_dead: "Cette livraison n'est pas abandonnée.",
  webhook_disabled: 'Ce webhook est désactivé.',
  connection_limit:
    "Le nombre maximal d'assistants connectés est atteint : en révoquer un d'abord.",
} as const

export type ConflictReason = keyof typeof CONFLICTS

/** Réponse 409 avec un motif stable (`reason`) et un texte sans détail sur le reste des données. */
export const conflict = (reason: ConflictReason): ConflictException =>
  new ConflictException({ statusCode: 409, message: CONFLICTS[reason], reason })

/** Comme `conflict`, avec des champs de plus dans le corps (par exemple le ticket courant d'un refus `stale`). */
export const conflictWith = (
  reason: ConflictReason,
  extra: Record<string, unknown>,
): ConflictException =>
  new ConflictException({ statusCode: 409, message: CONFLICTS[reason], reason, ...extra })
