# Automation rules

A project can hold automation rules that act on its tickets by themselves: "when this happens, if these conditions
hold, do these actions". They are set in Paramètres > "Automatisation" by whoever holds the permission
`project.automation.manage` (project administrators by default). Ordinary members neither see nor edit them in this
version.

Rules are chosen from a fixed catalogue: there is no expression language, no scripting and no outgoing call. The
rules that follow GitLab merge requests are separate and stay in the GitLab section (see [`gitlab.md`](gitlab.md)).
Tickets created at regular dates are separate too (see [`recurring-tickets.md`](recurring-tickets.md)); a rule on "Un
ticket est créé" runs on them like on any other.

## What a rule is made of

One trigger, optional conditions, and one to three actions run in order.

### Triggers

| Trigger (as shown)                                  | Fires when                                                                                       |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| "Un ticket est créé"                                | A ticket is created                                                                              |
| "Un ticket change de statut"                        | A ticket changes status; optionally only towards one status ("Vers le statut") or one category   |
| "L'attribution d'un ticket change"                  | The assignee changes, including to nobody                                                        |
| "Toutes les sous-tâches d'un ticket sont terminées" | The last unfinished sub-task of a parent reaches a done status; the rule then acts on the parent |
| "Un ticket n'a pas changé depuis un certain temps"  | A ticket that is not done has not been updated for N days (1 to 365)                             |
| "L'échéance d'un ticket approche ou est dépassée"   | A ticket that is not done is due in N days or less (0 to 30), or is overdue by at least N days   |

The last two are checked every hour by the maintenance job `automation.scheduled`. They fire once per ticket and
occurrence: once per period without change (a new change starts a new period), once per due date (moving the due
date starts a new one).

### Conditions

All the conditions set must hold; a rule without conditions applies to every ticket of the project. A ticket ruled
out by its conditions is not logged.

- ticket type among a list;
- priority among a list;
- carries a label;
- status category among "À faire", "En cours", "Terminé";
- is a sub-task, or is not one;
- nobody is assigned.

### Actions

| Action (as shown)        | Does                                                                                                    |
| ------------------------ | ------------------------------------------------------------------------------------------------------- |
| "Assigner"               | Assigns a chosen member, the project lead, the reporter, or nobody                                      |
| "Changer de statut"      | Moves the ticket to a status, through the workflow like the GitLab rules (a transition must lead there) |
| "Changer la priorité"    | Sets the priority                                                                                       |
| "Ajouter une étiquette"  | Adds a label                                                                                            |
| "Retirer une étiquette"  | Removes a label                                                                                         |
| "Fixer l'échéance"       | Sets the due date to today plus N days (0 to 365)                                                       |
| "Ajouter un commentaire" | Adds a plain-text comment (1,000 characters at most), signed "Automatisation : <rule name>"             |
| "Prévenir"               | Sends an in-app notification to the assignee, the lead, the reporter or a chosen member                 |

Actions run in order; one that fails stops the ones after it, and the failure is logged. Every action goes through
the same code as a person's change: history entry, webhook event, workflow transitions and WIP limits. A notification
respects each person's preferences (the new kind "Une règle d'automatisation me signale un ticket", in the
application by default, not by email) and never reaches someone who cannot read the ticket. Comments written by a rule
notify nobody.

In the ticket history and on comments, a change made by a rule shows as "Automatisation : <rule name>".

## Safety

- **No chaining.** A change made by a rule never triggers a rule, its own or another. Two mirrored rules ("passed to
  Terminé, move to En cours" and "passed to En cours, move to Terminé") each run once and stop.
- **Outside the request.** Event rules run from the event outbox after the change is saved, so a slow or failing rule
  never fails the person's action. Delivery is at least once and each rule runs at most once per event.
- **One project only.** A rule only reads and changes tickets of its own project. The statuses, types and members it
  names are checked when it is saved and again when it runs. When one of them disappears (status or type deleted,
  member removed), the rule shows "À corriger" in the list and fails cleanly at run time.
- **Archived.** Rules do not run in an archived project, nor on an archived ticket.
- **Limits.** 30 rules per project; 60 rule runs per minute per project, beyond which runs are dropped and one
  "rate_limited" failure is logged for that minute; scheduled triggers handle 50 tickets per rule and 500 per hourly
  run, the rest waits for the next run.

## Run log

"Voir les exécutions" lists the last 50 runs of a rule: time, ticket key, and outcome ("Réussie", or "Échouée" with
a short reason such as "Le workflow n'a pas de transition vers ce statut."). The list also shows the last run of each
rule. The maintenance job `automation.prune-runs` keeps 30 days and at most 200 runs per rule. Creating, changing,
enabling, disabling, reordering and deleting a rule are written to the audit log (`automation.create`,
`automation.update`, `automation.enable`, `automation.disable`, `automation.delete`).

## Webhooks and API

A change made by a rule is sent to webhooks like any other, with `actor: null` (see [`webhooks.md`](webhooks.md)); the
payload does not name the rule. The rules are managed through `/api/projects/:projectId/automation-rules`, used by the
web interface. They are not part of the public API `/api/v1` nor of the MCP server.
