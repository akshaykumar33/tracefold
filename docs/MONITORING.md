# Monitoring

Both services write one JSON object per line to standard output. There are no metrics, traces, alerts
or dashboards yet.

| Event                  | From   | Look at                                           |
| ---------------------- | ------ | ------------------------------------------------- |
| `request`              | web    | `route`, `status`, `duration_ms`                  |
| `request_error`        | web    | `request_id`, `error_code`, `stack`               |
| `email_failed`         | web    | `error_type`: the mail server is refusing or away |
| `job_finished`         | worker | `kind`, `outcome`, `attempt`, `duration_ms`       |
| `job_error`            | worker | `job_id`                                          |
| `maintenance`          | worker | `counts`: recovered jobs mean a worker died       |
| `database_unavailable` | worker | Repeats until the database returns                |

Error messages are left out on purpose, because they can quote submitted code.

First alerts to add: readiness failing, the oldest queued job over one minute, any `job_error`, and
no `maintenance` or `job_finished` activity while jobs wait.
