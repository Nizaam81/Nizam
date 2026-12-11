# Nizam's Trip Expense Tracker

Mobile-first React app for managing trip members, contributions, expenses, shared read-only trip links, petrol estimates, and PDF reports.

## Run locally

1. Configure the backend environment in `backend/.env` (see `backend/.env.example`). Keep the MongoDB connection string and all secrets out of source control.
2. From `backend`, run `npm install`, then `npm run create-admin` after setting `ADMIN_EMAIL` and a strong `ADMIN_PASSWORD` (at least 12 characters). The script creates the one admin account and does not provide public registration.
3. Start the API with `npm run dev`. The default API port is `5000`.
4. From `Front-end`, run `npm install` and `npm run dev`. The frontend defaults to `http://localhost:5000/api`; set `VITE_API_URL` to override it.

Required backend variables:

- `MONGODB_URL`
- `JWT_SECRET` (at least 32 characters)
- `ADMIN_EMAIL` and `ADMIN_PASSWORD` (for the one-time admin setup)
- `CLIENT_ORIGIN` (defaults to `http://localhost:5173`)

## API overview

- `POST /api/auth/login` — admin login
- `/api/trips` — admin-only trip, member, contribution, expense and sharing operations
- `/api/public/trips/:token` — read-only trip data using the private share token
- `/api/public/trips/:token/report.pdf` — read-only PDF report

Every transaction is stored separately and totals are calculated from the underlying contribution and expense records. Shared tokens are stored as SHA-256 hashes and remain valid until the administrator revokes all trip links.

## Form validation and member balances

The frontend validates sign-in, trip, member, expense, contribution, and petrol-calculator inputs with React Hook Form. Success and error feedback uses toast notifications. Each member has a fixed trip contribution target of ₹300; their remaining balance is calculated from recorded payments, so a member who has paid ₹200 is shown as owing ₹100.

Expense, member, and payment-history lists paginate in groups of 10. Downloadable reports include trip totals, member balances, category totals, payment history, and expense history. Generated share links remain valid until the administrator explicitly revokes all links for that trip.
