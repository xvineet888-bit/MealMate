# MealMate authentication, roles, and deployment

## What is implemented in this build

- Email/password customer signup and login.
- Provider signup creates a pending provider application. It does **not** grant provider privileges.
- Provider dashboard access is enabled only after an admin approves the application.
- Admin has no public signup route. Admin role must be assigned manually by a trusted project owner in the Supabase SQL Editor.
- Email confirmation callback, password reset, password update, sign-out, and server-side session refresh.
- `/dashboard` checks the authenticated Supabase user and reads the profile role on the server. The role switcher is removed from the authenticated workspace.
- Database Row Level Security (RLS) policies and restricted column grants prevent users from editing their own role, approving themselves, changing booking statuses directly, or reading other users' private records.
- Admin provider review uses the `review_provider_application` database function.
- Browser code uses only the Supabase publishable/anon key. Never put a service-role key in `NEXT_PUBLIC_*`, source code, GitHub, or a client component.

## Setup Supabase

1. Create a Supabase project.
2. In **SQL Editor**, run `supabase/schema.sql`.
3. In **Authentication → URL Configuration**, set the Site URL to your production domain. Add these redirect URLs:
   - `http://localhost:3000/auth/callback`
   - `https://YOUR_DOMAIN/auth/callback`
   - `https://YOUR_VERCEL_PREVIEW_DOMAIN/auth/callback` (only if you use preview deployments; prefer an exact URL or a carefully scoped wildcard).
4. In **Authentication → Providers → Email**, enable email/password and email confirmations. Keep confirmation enabled for production.
5. Set a strong password policy in Supabase Auth: minimum 12 characters and breached-password protection if available on your plan. Configure SMTP for reliable production email delivery. Supabase Auth applies rate limits; the optional CAPTCHA widget is not integrated in this code, so add and test a CAPTCHA token flow before enabling mandatory CAPTCHA in Supabase.
6. Enable and require MFA (TOTP) for administrator accounts before public launch. An MFA enrollment/challenge UI is not included in this milestone.
7. Copy `.env.example` to `.env.local` and set the project URL and publishable/anon key from **Project Settings → API**.
8. Restart the dev server after changing environment variables.

## Create the first admin safely

1. Sign up through `/signup` using the email address that should own the admin account.
2. Verify that email and sign in once so the `profiles` row is created.
3. In Supabase SQL Editor, run the following query after replacing the email with the exact admin email:

```sql
update public.profiles p
set role = 'admin'
from auth.users u
where p.id = u.id
  and lower(u.email) = lower('YOUR_ADMIN_EMAIL');
```

4. Sign out and sign back in. That account now receives the Admin dashboard.
5. Do not provide SQL Editor access or a service-role key to ordinary admins or providers. Only a trusted project owner should bootstrap or change admin roles.

## Role behaviour

- Customer signup always creates `profiles.role = 'customer'`.
- Provider signup stores a provider application. The trigger still creates the account as a customer. An admin approves the application through the Admin dashboard; the database function then assigns `provider` role.
- There is no public admin signup and no client-side role selector.
- Role updates are not granted to authenticated clients. RLS and column-level grants enforce the database boundary.

## Deploy to Vercel

1. Push the project to a **private GitHub repository** initially.
2. Import that repository into Vercel.
3. Add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in Vercel Project Settings → Environment Variables for Production and Preview as appropriate.
4. Deploy over HTTPS.
5. Add the exact production and preview callback URLs to Supabase Auth URL Configuration.
6. Test customer signup/verification/login, provider application/approval, password reset, logout, and direct URL access for each role.
7. Review Supabase Auth logs, database logs, backup settings, email deliverability, and project spend limits before public launch.

## GitHub safety

- `.env.local` is ignored by `.gitignore`; never commit it.
- Commit `.env.example` only; it contains placeholders.
- Never commit Supabase service-role keys, SMTP passwords, database passwords, access tokens, or real customer data.
- Enable GitHub secret scanning/push protection where available. If a secret was ever committed, rotate it immediately; deleting the line is not enough.
- Keep dependencies updated and run `npm audit` before launch. Review breaking fixes rather than blindly running `npm audit fix --force`.

## Important launch limitation — do not skip

Business-data screens now read and write provider listings, meal plans, trial bookings, subscriptions, reviews, favorites and reports through Supabase. This does not make the application production-ready by itself: apply the complete SQL schema, configure Auth/email, run the RLS test matrix with separate accounts, and complete the end-to-end checklist. Payment processing is not integrated; subscription records remain pending/unpaid. Provider identity/business verification, operational policies, privacy policy, terms, support contacts, backups and monitoring remain launch requirements.

## Push to GitHub

Create an empty private repository on GitHub, then run these commands from the project root (replace the URL):

```bash
git init
git add .
git status
git commit -m "Add MealMate authentication and role security"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPOSITORY.git
git push -u origin main
```

Before `git commit`, inspect `git status` and confirm `.env.local` is not listed. If you accidentally committed a secret, rotate it in Supabase immediately; a later deletion does not remove it from Git history.
