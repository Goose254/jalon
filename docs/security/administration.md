# Instance administration keys

Which instance keys let their holder become, or act as, an instance administrator, and which are safe to hand to someone else through a custom instance role. Only what the code enforces is stated here. The keys are defined in `packages/shared/src/permissions.ts`; roles and grants are managed under Administration.

## The rule behind it

Nobody grants, changes or defines a role carrying a key they do not hold at that scope. The same rule applies to the account actions below: where an action would make an account, an invitation or a token worth more than what the caller holds, the caller must hold every instance key (for administrator accounts) or every key the grant carries (for tokens). A refusal is a `403` that names nothing the caller cannot see.

## `instance.users.manage`

This key does not make its holder an instance administrator. Without holding every instance key, the holder can still:

- invite ordinary people, renew and revoke their invitations;
- deactivate and reactivate accounts that are not instance administrators;
- issue a reset link for an account that is not an instance administrator, and revoke its sessions;
- list accounts and read their sign-in methods and sessions.

Only an account holding every instance key can:

- set or clear the administrator flag on any account;
- create or renew an invitation that grants administrator;
- act on an account that is an instance administrator: reset link, deactivation, reactivation, session revocation.

A reset link lets its holder set a new password and second factor on the account, so it gives that account's access. The rule above protects administrator accounts only: an account that holds other instance keys through a custom role can still be reset by a holder of `instance.users.manage`. Give the key to people who may take over any non-administrator account.

## Other instance keys

| Key                                | What it gives                                                                                                                                                                                                     |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `instance.roles.manage`            | Define roles and grant them at the instance. Only roles whose keys the holder holds can be defined or granted, so it cannot be used to gain keys.                                                                 |
| `instance.groups.manage`           | Manage groups and their members. Putting someone in a group that carries a role needs the keys of that role.                                                                                                      |
| `instance.projects.administer`     | List every project and space and enter one by granting oneself a role there (recorded in the audit log and flagged in the member list). It counts as holding every project and space key when defining roles.     |
| `instance.projects.create`         | Create projects; the creator administers the project they create.                                                                                                                                                 |
| `instance.spaces.create`           | Create spaces.                                                                                                                                                                                                    |
| `instance.service_accounts.manage` | Create service accounts and issue their tokens. A token, and the reactivation of an account, need the caller to hold every key the account's grants carry on each project and space the token or account reaches. |
| `instance.integrations.manage`     | Configure GitLab connections. Calls go only to addresses the [address policy](outbound.md) allows.                                                                                                                |
| `instance.audit.read`              | Read the audit log.                                                                                                                                                                                               |

Changing or removing a member of a project or a space needs the keys of the member's current role as well as of the new one, so a holder of `project.members.manage` or `space.members.manage` cannot remove or demote someone holding a stronger role.
