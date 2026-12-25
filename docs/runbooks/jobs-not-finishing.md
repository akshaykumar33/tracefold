# Runbook: submissions are not finishing

**What users see:** "Analyzing your code" for more than a few seconds, then a message that it waited
too long.

## Check

1. Is a worker connected? Its log should contain `worker_connected` with no later
   `database_unavailable`.
2. What is the queue doing? As `tracefold_worker`:

   ```sql
   SELECT status, count(*), min(created_at) FROM jobs
   WHERE status IN ('QUEUED', 'RUNNING') GROUP BY status;
   ```

   - Old `QUEUED` rows mean no worker, or too few.
   - `RUNNING` rows with an old lease mean a worker died. Another one requeues them.

## Fix

- Start or restart the worker. This is safe at any time: unfinished jobs return to the queue.
- If the log shows `job_error` for every job, compare `SOURCE_ENCRYPTION_KEY` in both services.

Do not edit job rows by hand.
