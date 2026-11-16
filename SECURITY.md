# Security policy

Jalon is built to be closed by default: nothing is reachable or visible unless it was opened on purpose and documented. Reports that show a way around that are especially welcome.

## Reporting a vulnerability

Please do not open a public issue for a security problem.

Report it privately through GitHub: on the repository page, open the **Security** tab and choose **Report a vulnerability**. This creates a private advisory that only the maintainers can read.

Include what you can of the following:

- the version or commit you tested;
- how to reproduce the problem, step by step;
- what an attacker gains from it;
- whether it needs an account, and which kind.

You will get an acknowledgement, and we will keep you informed while the problem is confirmed and fixed. Please give us a reasonable time to release a fix before you publish details.

## Supported versions

Jalon is at an early stage. Only the latest release receives security fixes.

## What is in scope

- The API, the web application and the installer in this repository.
- The default deployment described in `docs/install.md`.

Out of scope: problems that require an administrator of the instance or of the server to act against their own installation, and vulnerabilities in third-party software that Jalon does not configure insecurely.

## How Jalon is meant to behave

These are the properties a report can be measured against:

- Every API route declares how it is protected; the API refuses to start if one does not. The routes reachable without a session are listed in [`docs/security/exposure-register.md`](docs/security/exposure-register.md), and a test fails when that list and the code disagree.
- Accounts exist by invitation only. There is no self-registration and no self-service password reset.
- Sign-in never reveals whether an account exists.
- Passwords, authenticator secrets, invitation links, recovery codes and session identifiers are never stored in the clear and never written to logs or to the audit trail.
- The audit trail is append-only at the database level.
