# MealMate project scope
MealMate is a web-based platform for students, fresh graduates and working professionals moving to unfamiliar localities. Users discover nearby tiffin providers and home cooks, compare menus/prices/timings/plans, request a paid one- or two-day trial, then subscribe to regular monthly or yearly meal plans.
Core: **Discover. Try. Subscribe.**
Not a food delivery service. MealMate does not prepare food or run delivery operations.
Prototype roles: Customer (search/trial/subscription), Provider (profile/menu/price/plan/availability/booking management), Admin (provider approval/listings/reports).
Academic prototype implementation: Supabase Auth and database persistence with role-based permissions and RLS; provider application approval and self-managed listing publication; provider-owned listings and meal plans; customer trial bookings, reviews, favorites and reports; subscription lifecycle records; simulated payment only. Provider-created data is required for live discovery.
Future: payment gateway with trusted server-side webhook verification, provider identity/business verification, operational policies, privacy policy, terms, support, backups, monitoring and mobile app using shared backend APIs.


## Provider verification and listing publication
- Admin reviews a provider's initial account/application once to verify that the provider is legitimate.
- After the provider account is verified and receives the `provider` role, the provider can create and publish listings directly.
- New listings and meal plans are discoverable automatically when the provider marks the listing available.
- Providers set and update their own regular prices and 1-day/2-day trial charges. These changes do not require admin approval.
- Admin does not approve individual listings or prices. Admin handles reports, suspicious activity, and moderation; reported or fraudulent listings can be unpublished through moderation controls/database policy.
