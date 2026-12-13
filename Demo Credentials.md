# OpenPride demo access

Use only the designated development database and fictional information. No demo login is enabled on production. The development route is on hold pending fleet reconciliation. On 13 December 2026 the eight separate login items were staged and retrieved. The server roles were exercised with disposable passwords on an isolated test database. No development deployment or population is implied.

After the route and seed are verified, open **Sign in** on the development site. The shared entry is limited to the demo member. Changes are visible to other testers. Staff, organization and AI logins use the password form and their own restricted login item. Retrieve only the assigned role through the authorized 1Password service account.

| Key | Access | Login item in Open Group - Development |
|---|---|---|
| member | Shared member, plans and Passport | OpenPride — Development demo — member |
| organizer | Demo Collective owner | OpenPride — Development demo — organizer |
| nonprofit | Demo Nonprofit owner | OpenPride — Development demo — nonprofit |
| creator | Demo Creator Studio owner | OpenPride — Development demo — creator |
| moderator | Reports and moderation | OpenPride — Development demo — moderator |
| admin | Development administration | OpenPride — Development demo — admin |
| aiMember | Labelled AI member | OpenPride — Development demo — aiMember |
| aiOrganizer | Labelled AI editor of Demo Collective | OpenPride — Development demo — aiOrganizer |

These are role fixtures. They do not satisfy the 500-per-role population requirement. Keep all generated activity out of public discovery, real demand metrics, marketing and launch counts.

## Operator procedure

Confirm the pinned host, deployment owner, backup, database and environment first. For the designated development deployment use `OPENPRIDE_ENV=development` and `openpride_dev`. Stream a single JSON object containing exactly the eight keys above and their respective password values to the deployed seed command with `--demo --role-passwords-stdin`. Use a protected service-account process, with tracing and output capture off. Do not put secrets in arguments, Git, logs or tickets.

Each password must be distinct and contain 24 to 128 printable ASCII characters without spaces. A change to a managed password invalidates sessions, login links and agent tokens for that identity. Running the ordinary demo seed without the password flag preserves existing hashes. Suspended accounts, role mismatches and identity conflicts require investigation. The demo transaction aborts before committing any affected role. Do not change a real account to resolve a conflict.

## Reset a local test sandbox

On a non-root Linux development account with PostgreSQL server tools, Node and the workspace dependencies installed, run a focused command from the repository root in a clean test shell.

```sh
OPENPRIDE_ENV=test bash tools/demo-sandbox psql -XAtc 'SELECT account_type, count(*) FROM users GROUP BY account_type'
```

Each invocation starts from fresh migrations and the same synthetic seed. The temporary server uses a private Unix socket with peer authentication and no TCP listener. The command receives a minimal environment and the temporary database connection. Use only trusted local commands. Exiting the command stops and purges that cluster, including on command failure. A failed shutdown retains the directory for inspection. The wrapper rejects inherited DATABASE_URL values and production mode. It leaves the persistent development fixtures alone.

## Apple review

The App Store Connect App Review Information field for OpenPride iOS 1.0.0 is maintained separately by the existing review owner. Keep the reviewer login independent. Never send a development password, replace review access or submit these identities to another service.
