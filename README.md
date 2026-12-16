# Venue mapping

QED venue proposals for clients, as password-protected web pages instead of PDFs.

- **Stack:** Next.js (App Router) on Vercel. Data and photos will live in Supabase (EU region), never in this repo.
- **Branding:** QED (Dark Teal `#2C4D5C`, Green `#27C490`, Poppins).
- **Privacy:** every page is excluded from search engines (`robots.txt`, `X-Robots-Tag`, meta robots).

## Local development

```bash
npm install
npm run dev
```

## Roadmap

1. Base site and QED branding
2. Supabase schema (venues, photos, client pages, pricing rows) and storage
3. Client page layout and per-page password
4. First real proposal: ACCIS – WCCRC 2027 gala dinner
5. QED subdomain, then an admin screen for the coordination team
