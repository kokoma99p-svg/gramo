# GRAMO React Control

A React + JSX restaurant ordering app for GRAMO with a private admin dashboard, Supabase database, Resend email notifications, and Vercel deployment support.

## What is included

- React + JSX public website
- Mobile-first ordering flow
- Gram-based configurator with live price and calories
- Cart / checkout
- Reservation form
- Private `/admin` dashboard
- Admin control over site settings, sections, offers, categories, ingredients, and sizes
- Orders and reservation management
- Supabase schema + seed data
- Resend customer/admin emails
- Vercel-compatible API routes

## Local setup

```bash
npm install
cp .env.example .env
npm run dev:full
```

Open:

- Website: `http://localhost:5173`
- Admin: `http://localhost:5173/admin`
- API: `http://localhost:3000/api/health`

## Supabase setup

1. Create a Supabase project.
2. Open SQL Editor.
3. Run `sql/schema.sql`.
4. Copy your Supabase URL and service-role key into `.env`.

The service-role key is used only by the backend/serverless API. It is never exposed to React/browser code.

## Environment variables

```env
PUBLIC_SITE_URL=https://your-vercel-domain.vercel.app
PORT=3000
ADMIN_PASSWORD=change-this-admin-password
JWT_SECRET=change-this-to-a-long-random-secret
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
RESEND_API_KEY=re_xxxxxxxxxxxxxxxxxxxxx
MAIL_FROM=GRAMO <noreply@yourdomain.com>
ADMIN_EMAIL=owner@yourdomain.com
RESTAURANT_EMAIL=owner@yourdomain.com
```

## Vercel deployment

1. Push the project to GitHub.
2. Import the repo into Vercel.
3. Build command: `npm run build`.
4. Output directory: `dist`.
5. Add the environment variables above.
6. Deploy.

Vercel uses:

- `api/index.js` for serverless API routes
- `dist` for the React build
- `vercel.json` rewrites for SPA routing and `/api/*`

## Admin login

Go to `/admin` and use the value of `ADMIN_PASSWORD`.

Admin can control:

- Homepage text and visible sections
- Offers
- Categories
- Ingredients
- Sizes
- Ordering settings
- Reservation settings
- Business details
- Orders
- Reservations

## Notes

The app includes fallback demo data so the public UI can still render during development. Real order and reservation submission requires Supabase configuration.
