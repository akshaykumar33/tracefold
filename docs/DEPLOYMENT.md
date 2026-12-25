# Deployment

**Nothing is deployed, and no infrastructure is provisioned.** This lists what a first deployment
needs. Creating any of it needs the owner's authorization.

| Need           | Requirement                                                                                                         |
| -------------- | ------------------------------------------------------------------------------------------------------------------- |
| Web server     | A Node 24 host for `next start`, behind a proxy that sets the client address                                        |
| Worker         | A long-running container: no inbound traffic, memory limit, read-only disk, and network access to the database only |
| PostgreSQL 17+ | The three roles from `infrastructure/docker/postgres-init`, with new passwords, and TLS                             |
| Secrets        | A secret store. The web server and worker share only the encryption key                                             |
| Migrations     | A release step that runs as `tracefold_owner` before new code starts                                                |
| Backups        | Retention decided with [DATA_RETENTION](DATA_RETENTION.md), and a restore tested                                    |

## Order of a release

1. Build and test one commit.
2. Apply migrations. They work with the running version.
3. Deploy the worker, then the web server.
4. Check `/api/health/ready`, then submit an example and erase it.

To roll back, deploy the previous build. Migrations stay in place.

Container images, infrastructure code and staging do not exist yet.
