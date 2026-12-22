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
    "Ce ticket ne peut pas être le parent : un ticket a pour parent un epic du projet qui n'a pas de parent, une sous-tâche un ticket du projet qui n'est ni un epic ni une sous-tâche.",
  epic_has_children: 'Ce ticket a des enfants : son type doit rester un epic.',
  subtask_needs_parent: 'Une sous-tâche a un parent : choisir un ticket du projet.',
  subtask_has_children: 'Ce ticket a des enfants : il ne peut pas devenir une sous-tâche.',
  has_subtasks: 'Ce ticket a des sous-tâches.',
  subtasks_not_done: 'Des sous-tâches de ce ticket ne sont pas terminées.',
  move_unmapped: "Le type ou le statut de destination n'est pas choisi pour tous les tickets.",
  move_drops_values:
    "Des valeurs de champs personnalisés n'existent pas dans le projet de destination : confirmer pour les abandonner.",
  move_subtask: 'Une sous-tâche se déplace avec son parent.',
  move_same_project: 'Le projet de destination est le projet du ticket.',
  bulk_too_large:
    'Trop de tickets correspondent au filtre pour une seule action : affiner la sélection.',
  export_too_large: "L'export dépasse le nombre maximal de tickets : affiner le filtre.",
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
  sprint_not_started: "Ce sprint n'a pas démarré : il n'a pas encore de burndown.",
  sprint_already_active: 'Un sprint est déjà actif sur ce projet.',
  invalid_destination:
    'Les tickets non terminés vont au backlog ou dans un sprint planifié du même projet.',
  epic_in_sprint: 'Un epic ne se met pas dans un sprint.',
  version_in_use: 'Des tickets sont encore dans cette version.',
  version_archived: 'Une version archivée ne reçoit plus de ticket.',
  issue_archived: 'Ce ticket est archivé : le restaurer pour le modifier.',
  not_done: "Seul un ticket terminé s'archive.",
  has_open_subtasks:
    "Des sous-tâches de ce ticket ne sont pas terminées : elles s'archivent avec lui une fois terminées.",
  not_archived: "Ce ticket n'est pas archivé.",
  subtask_follows_parent: "Une sous-tâche s'archive et se restaure avec son parent.",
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
  recurrence_limit: 'Le nombre maximal de tickets récurrents du projet est atteint.',
  recurrence_invalid: "Cette récurrence n'est pas valide pour ce projet.",
  project_archived: 'Ce projet est archivé.',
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
  template_limit: 'Le nombre maximal de modèles de ticket du projet est atteint.',
  time_tracking_disabled: "Le suivi du temps n'est pas activé sur ce projet.",
  time_entry_locked:
    'Cette saisie de temps est trop ancienne : seule une personne qui gère le temps du projet la change.',
  time_date_future: 'La date de travail ne peut pas être dans le futur.',
  automation_limit: "Le nombre maximal de règles d'automatisation du projet est atteint.",
  delivery_not_dead: "Cette livraison n'est pas abandonnée.",
  webhook_disabled: 'Ce webhook est désactivé.',
  wip_limit_reached: "La limite d'en-cours de cette colonne est atteinte.",
  connection_limit:
    "Le nombre maximal d'assistants connectés est atteint : en révoquer un d'abord.",
  guests_disabled:
    "Les invités ne sont pas acceptés ici : l'interrupteur de l'instance ou du projet est éteint.",
  guest_email_refused: 'Cette adresse ne peut pas être invitée.',
  guest_limit: "Le nombre maximal d'invités est atteint.",
  guest_share_limit: 'Cet invité a déjà le nombre maximal de partages.',
  guest_unknown: "Cet invité n'est pas rattaché ici : l'administration de l'instance l'y rattache.",
  guest_inactive: 'Cet invité est désactivé.',
  page_restricted: 'Une page à la lecture restreinte ne se partage pas avec un invité.',
  page_not_shareable: 'Seule une page avec du contenu se partage, en lecture seule.',
  guest_comment_fixed: "Le commentaire d'un invité reste visible des invités.",
  no_guest_share: "Ce ticket n'est partagé avec aucun invité.",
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
