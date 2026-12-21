# Production deployment

## Frontend

`.github/workflows/ci.yml` runs tests, typecheck and production builds for pull requests and pushes to `main`. Frontend deployment is a deliberate manual action so an ordinary push cannot unexpectedly replace production.

Configure a GitHub Environment named `production` with these **secrets**:

- `PRODUCTION_DEPLOY_SSH_KEY`: private SSH key for the deployment account.
- `PRODUCTION_MAIN_SUPABASE_URL` and `PRODUCTION_MAIN_SUPABASE_ANON_KEY`.
- `PRODUCTION_MANAGEMENT_SUPABASE_URL` and `PRODUCTION_MANAGEMENT_SUPABASE_ANON_KEY`.

Optional environment **variables**:

- `PRODUCTION_DEPLOY_SERVER` (defaults to `13.213.114.80`).
- `PRODUCTION_DEPLOY_USER` (defaults to `ubuntu`).

Then open **Actions → Deploy frontend → Run workflow** on `main`. The workflow uses `scripts/deploy-frontend.ps1` to build, transfer and activate both web apps, then checks the public sites and API health endpoint. Failed activation follows the script's rollback path. Keep the production environment restricted to trusted maintainers and add required reviewers if manual approval is desired.

The deploy script runs `scripts/assert-release-features.ps1` before building or uploading, even with `-SkipChecks`. It blocks a source snapshot that drops the Reading/Listening highlight fixes or restores the AI Examiner topbar link. If those features are deliberately redesigned, update the guard and its focused tests in the same change. Deploy from the current `main` source; a manual deployment using an older copy of the script bypasses this guard.

## Backend

`.github/workflows/ci.yml` runs `mvn verify` and stores the deployable JAR as a 14-day workflow artifact. The repository currently has no production backend deployment procedure or service definition. Add backend CD only after the production runtime (service/container name, deploy path and restart/rollback contract) is documented; do not infer these from the frontend host or alter the production database as part of deployment setup.
