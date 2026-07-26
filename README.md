# fishtank 🐟

Test tank for [gloop](https://github.com/dglazkov/gloop)'s **Big Fish** capability: this repo
starts empty except for one deliberately broad seed issue. gloop's triage should flag it for a
design session, the design session should decompose it into sub-issues, and the loop should then
build the whole thing.

The app being built: a real-time chat application (Firebase + Cloud Run). See the seed issue.

This repo is operated by an autonomous loop. Expect machine-filed issues and machine-opened PRs.

## Presence sweep (production scheduling)

Clients heartbeat `channels/{id}/presence/{uid}` every 30s and treat a user as **online** iff
`lastSeen` is within the last 60s (`web/src/lib/presence.ts`), so correctness never depends on
server-side cleanup. The Cloud Run endpoint `POST /api/presence/sweep` (header `x-sweep-token`,
value from the `SWEEP_TOKEN` env var) deletes presence docs older than 90s as hygiene only.

In production, schedule it with Cloud Scheduler:

```sh
gcloud scheduler jobs create http presence-sweep \
  --schedule="* * * * *" \
  --uri="https://<cloud-run-service-url>/api/presence/sweep" \
  --http-method=POST \
  --headers="x-sweep-token=<SWEEP_TOKEN>" \
  --oidc-service-account-email=<scheduler-sa>@<project>.iam.gserviceaccount.com
```

Cloud Run IAM: if the service does not allow unauthenticated invocations, grant the scheduler's
service account `roles/run.invoker` on the service (`gcloud run services add-iam-policy-binding …
--member=serviceAccount:<scheduler-sa> --role=roles/run.invoker`) and use the OIDC flag above; the
`x-sweep-token` header is still required either way.
