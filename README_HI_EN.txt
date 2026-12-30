# SKILL EARN INDIA — Full Learning Platform Starter

## इस ZIP में क्या है
- Mobile-first responsive learning website / PWA.
- 8 tracks: Coding, DSA, Video Editing, Graphic Design, AI, Freelancing, Office Skills, Website/App Development.
- 50+ structured lessons with concept, practical and assignment.
- 50 MCQ questions with answer explanations.
- 65 hands-on challenge prompts across all tracks.
- 9 portfolio project briefs with steps and deliverables.
- 4-week roadmap and 7-day repeatable routine.
- Local learning profile, lesson completion, quiz score and project progress.
- Local admin lesson editor (browser-only preview).
- Subscription plan UI: Free ₹0, Starter ₹49/month, Pro ₹99/month.
- PWA manifest, service worker, SVG icon.
- Cloudflare Worker + D1 starter schema for the next secure backend phase.

## Run locally
1. Extract the ZIP.
2. Open a terminal in this folder.
3. Run `python -m http.server 8000` (or use VS Code Live Server).
4. Open `http://localhost:8000`.
5. `index.html` directly via file:// may block loading JSON; use a local server.

## Deploy static site
Upload the folder contents to a static hosting service that serves `index.html` at the root. Use HTTPS so PWA install/service worker features can work. Cloudflare Pages is suitable. This is a static front end; it does not need a GitHub account if you choose a direct upload workflow supported by your hosting dashboard.

## Important: Paid subscription is NOT live in this ZIP
The pricing page and plan selection UI are ready, but this ZIP does not collect money and does not unlock paid access securely. A real paid app requires:
1. A Razorpay (or other gateway) merchant account and KYC approval.
2. A backend endpoint to create subscriptions using secret keys stored only as server secrets.
3. A verified webhook signature and idempotent event handling.
4. Login/authentication and database-backed subscription entitlement checks on every paid API request.
5. Admin authentication and protected lesson publishing.
Never put payment secret keys in `app.js`, HTML, or any public file. Never trust localStorage or a browser-selected plan as proof of payment.

## Cloudflare backend starter
1. Install Node.js and Wrangler on a computer.
2. Create D1 database: `npx wrangler d1 create skill-earn-db`.
3. Put returned database ID in `wrangler.toml`.
4. Run schema: `npx wrangler d1 execute skill-earn-db --remote --file=database/schema.sql`.
5. Deploy API starter: `npx wrangler deploy`.
6. Set `ALLOWED_ORIGIN` to your actual website domain.
7. The worker currently offers health/plans endpoints and deliberately returns 501 for payment/admin writes until secure auth and gateway verification are implemented.

## Content / learning method
Suggested routine: 45–60 minutes daily. Read the concept, complete practical, solve challenge, write what you learned, then add screenshots/code/demo to portfolio. For code, use a compiler/IDE and test edge cases. For editing/design, use your chosen editor and export original work.

## Safety and student privacy
For minors, use parent/guardian involvement and consent. Collect only necessary information. Do not request Aadhaar, bank details, passwords, OTPs, private photos or sensitive data. Add a privacy contact and lawful data handling before public launch.

## Troubleshooting
- Blank course grid: open through local server/HTTPS; check that `data/content.json` exists.
- PWA not installing: use HTTPS and a supported browser; service workers do not work from all file:// contexts.
- Progress missing on another phone: current progress is local to one browser. Account login + database sync is not included yet.
- Custom lesson not visible to other students: local editor is only a local preview; use secured admin API/database before publishing.
