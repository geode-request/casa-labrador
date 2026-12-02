# Casa Labrador Resort website

Static site (HTML/CSS/JS) that runs on **GitHub Pages**, with a free **Supabase** backend for login and cloud-saved bookings. Log in on any phone or computer and see the same bookings.

GitHub Pages can't run server code, so Supabase is the backend. The keys in `config.js` are public by design; the rules in `supabase.sql` keep each guest's data private.

## 1. Try it locally (demo mode)
Open `index.html` in a browser. With `config.js` empty, accounts and bookings are stored only in that browser.

## 2. Set up the backend (about 5 minutes)
1. Create a free project at https://supabase.com.
2. SQL Editor, New query, paste `supabase.sql`, Run.
3. Project Settings, API: copy **Project URL** and **anon public key** into `config.js`.
4. Authentication, Providers, Email: for quick testing, turn off "Confirm email" (otherwise guests must click an email link before first login).
5. Authentication, URL Configuration: set Site URL to your GitHub Pages address (step 3).

## 3. Put it on GitHub Pages
1. Create a GitHub repo and upload all these files (or `git push`).
2. Settings, Pages, Source: "Deploy from a branch", branch `main`, folder `/ (root)`.
3. Your site appears at `https://<username>.github.io/<repo>/`.

## 4. Become admin
Sign up on the live site, then run in the Supabase SQL Editor:
```sql
insert into public.admins (user_id) select id from auth.users where email = 'YOUR_EMAIL';
```
An "Admin" link then shows all bookings.

## Photos
Put images in `images/`: `hero.jpg`, `garden.jpg`, `ocean.jpg`, `villa.jpg`, `g1.jpg` to `g6.jpg`. Missing ones fall back to colour gradients.

## Customize
Rooms and prices: `ROOMS` at the top of `app.js`. Contact details: `index.html`.
