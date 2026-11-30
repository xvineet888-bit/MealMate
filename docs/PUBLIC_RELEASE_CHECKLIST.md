# Public release checklist

1. Back up Supabase and apply the new hardening migration to a staging database first. For a fresh database use schema.sql. Existing databases must already have the earlier migrations applied.
2. Deploy the matching frontend and verify discovery, comparison, reviews, booking and provider/admin dashboards. The migration removes public contact columns and review customer/booking identifiers; old frontend wildcard queries may fail until redeployed.
3. Test anonymous subscription RPC rejection, unrelated customer rejection, legitimate customer cancellation, cross-provider plan/review rejection, and denial of direct reads of restricted columns. Test callback redirects with normal relative paths and external/backslash paths.
4. With Node 24 run npm ci, npm audit --audit-level=high, npm run typecheck and npm run build. CI also runs these checks.
5. In your original Git clone, scan all branches and tags with a history-aware secret scanner (e.g. Gitleaks). Inspect GitHub Actions logs, releases and other published artifacts. Rotate any exposed secrets; deleting a file from the latest commit is not enough.
6. Verify live Supabase RLS and function grants, then push the updated files. Make the repository public only after the checks pass. Enable private vulnerability reporting and secret scanning where available.

No license has been selected; public visibility does not itself grant an open-source license. Choose one only with the agreement of the copyright holders. Payments remain simulated. Provider owner IDs remain readable because existing dashboard queries rely on them; review whether this is acceptable before production.

Validation status: static source edits only; dependency installation, live SQL execution, Git history and deployment tests are not verified.
