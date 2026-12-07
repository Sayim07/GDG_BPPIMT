# Tracker — GDG on Campus BPPIMT

> **Reference:** Mirrors [ImplementationPlan.md §1](file:///s:/sayim/GDG-web/brain/ImplementationPlan.md#L10) and [progress.md](file:///s:/sayim/GDG-web/brain/progress.md) for architectural milestones and detailed codebase progress.

---

## 1. Phase Status Boards

### Phase 0: Architecture & Tooling Setup
| Task ID | Task Description | Owner | Status | Notes |
| :--- | :--- | :--- | :---: | :--- |
| **T0.1** | Generate full documentation set in `/brain` | Tech Lead | **Done** | All 8 specification files created, synchronized, and verified. |
| **T0.2** | Initialize Next.js 15 + TypeScript + Tailwind | Tech Lead | **Done** | Clean Next.js 15 App Router setup with Tailwind CSS. |
| **T0.3** | Install dependencies & typography assets | Tech Lead | **Done** | Product Sans WOFF2 files installed in `/public/fonts/`. |
| **T0.4** | Configure GDG brand tokens in Tailwind | Tech Lead | **Done** | Blue `#4285F4`, Red `#EA4335`, Yellow `#FBBC04`, Green `#34A853`. |
| **T0.5** | **[BLOCKING EXIT]** Build & Typecheck Pass (`npm run build`) | Tech Lead | **Done** | Production build passed cleanly (zero errors). |

---

### Phase 1: Stitch UI Prototyping & Visual Alignment
| Task ID | Task Description | Owner | Status | Notes |
| :--- | :--- | :--- | :---: | :--- |
| **T1.1** | Create project on Google Stitch | UI/Tech Lead | **Done** | Stitch Project `10367347670668724233` created. |
| **T1.2** | Generate screen mockups for GDG on Campus BPPIMT | UI/Tech Lead | **Done** | Clean, light-mode screen `7d49c9f19b0c4f5ea1974c70e5420379`. |
| **T1.3** | **[BLOCKING EXIT]** Review & Fetch Screen Structure | Tech Lead | **Done** | Downloaded and transformed to clean React components. |

---

### Phase 2: Core Components & Anti-AI Slop Polish
| Task ID | Task Description | Owner | Status | Notes |
| :--- | :--- | :--- | :---: | :--- |
| **T2.1** | Populate JSON datasets in `/src/data/` | Frontend Dev | **Done** | Adhering strictly to Schema.md (`chapter`, `tracks`, `pillars`, `events`, `team`, `faq`). |
| **T2.2** | Implement responsive `Navbar` | Frontend Dev | **Done** | Clean two-tier brand header + Desktop menu + Mobile drawer + GDG 4-color SVG logo. |
| **T2.3** | Implement official `Footer` with branding rules | Frontend Dev | **Done** | Exact name compliance & student community disclaimer. |
| **T2.4** | Implement `Hero` section | Frontend Dev | **Done** | Authentic Google 4-color accent bar + Product Sans typography + direct CTA. |
| **T2.5** | **[BLOCKING EXIT]** Technical Domains Grid | Frontend Dev | **Done** | Flat Google Material 3 cards with clean 1px border highlight tones. |

---

### Phase 3: Events Hub, Team Directory & Dedicated Routing
| Task ID | Task Description | Owner | Status | Notes |
| :--- | :--- | :--- | :---: | :--- |
| **T3.1** | Build Dedicated `/events` Route | Frontend Dev | **Done** | Standalone page (`src/app/events/page.tsx`) with breadcrumb back to Home. |
| **T3.2** | Build Dedicated `/team` Route | Frontend Dev | **Done** | Standalone page (`src/app/team/page.tsx`) with breadcrumb back to Home. |
| **T3.3** | Implement Empty State Announcements | Frontend Dev | **Done** | Clean Google typography Gen-Z + Professional tone placeholders. |
| **T3.4** | Build `FAQ` Accordion | Frontend Dev | **Done** | Fast, accessible toggle with zero scroll over-easing. |
| **T3.5** | **[BLOCKING EXIT]** Zero Broken Links & Zero Discord/Bevy | Frontend Dev | **Done** | All third-party links validated. |

---

### Phase 4: Developer Tooling & Brand Typography
| Task ID | Task Description | Owner | Status | Notes |
| :--- | :--- | :--- | :---: | :--- |
| **T4.1** | Integrate Agentation MCP Visual Feedback | Tech Lead | **Done** | Active on localhost:3000 with movable draggable toolbar and sync to port 4747. |
| **T4.2** | Integrate Product Sans / Google Sans | Tech Lead | **Done** | Preloaded via `next/font/local` across the entire application. |
| **T4.3** | Anti-AI-Slop Purge | Tech Lead | **Done** | Purged capsule badges, nested card inceptions, neon glows, and glassmorphism. |

---

### Phase 5: Production Deployment & Verification
| Task ID | Task Description | Owner | Status | Notes |
| :--- | :--- | :--- | :---: | :--- |
| **T5.1** | Production build test (`pnpm run build`) | Tech Lead | **Done** | Verified with 0 type errors, 37/37 routes built. |
| **T5.2** | Deployment to Vercel | Tech Lead | **Done** | Deployed at `gdgbppimt.vercel.app` with MongoDB env vars. |
| **T5.3** | **[BLOCKING EXIT]** Final Sign-Off | Tech Lead | **Done** | Verified live and ready for Phase 6–7 extensions. |

---

### Phase 6: MongoDB Atlas, Admin Console & Google Sheets Sync
| Task ID | Task Description | Owner | Status | Notes |
| :--- | :--- | :--- | :---: | :--- |
| **T6.1** | Connect MongoDB Atlas (`gdg_bppimt`) | Tech Lead | **Done** | Pooled serverless client in `src/lib/mongodb.ts`. |
| **T6.2** | Migrate Admin Store & await event toggles | Tech Lead | **Done** | `upsertCustomEventAsync()` persists toggles directly to MongoDB. |
| **T6.3** | Codebase-only Events + `hiddenOnSite` Preview | Tech Lead | **Done** | Events managed in `all-events.ts`; `/sm.admin` toggles visibility & preview. |
| **T6.4** | Universal QR Attendance Scanner (`jsQR`) | Tech Lead | **Done** | `BarcodeDetector` + downscaled `jsQR` fallback + animated viewfinder + Sheet/Mongo sync. |

---

### Phase 7: GDG Run Dev 4-Round Relay & Custom Ticket
| Task ID | Task Description | Owner | Status | Notes |
| :--- | :--- | :--- | :---: | :--- |
| **T7.1** | Add `gdg-run-dev-2026` with Caps & 2-Phase RSVP | Tech Lead | **Done** | Display Cap `100`, Hard Cap `120`, Phase A/B + 3 schedule timers. |
| **T7.2** | Randomized 4-Member Squad Generator | Tech Lead | **Done** | Pairs 1 Laptop Bringer + 3 teammates (`RUN-XXXX`) in `rundev_squads`. |
| **T7.3** | Custom SVG/PNG Ticket (`rundev-ticket-base.svg`) | Tech Lead | **Done** | Prints Team Name, Student Name, Ticket ID & QR; downloadable as PNG. |
| **T7.4** | 4-Round Relay Portal (`/events/[id]/play`) & Judge Tab | Tech Lead | **Done** | 40-min server clock, Figma/Notes/Live URL/Silent Quiz + Live Leaderboard. |
| **T7.5** | **[BLOCKING EXIT]** Clean Test Data & Build Pass | Tech Lead | **Done** | See [progress.md](file:///s:/sayim/GDG-web/brain/progress.md) for full details. |

---

## 2. Blockers Log
| Date | Task ID | Blocker Description | Resolution / Status |
| :--- | :---: | :--- | :--- |
| 2026-11-06 | - | Webpack chunk 223.js missing due to concurrent build/dev collision | Purged `.next` directory and restarted dev server cleanly. Resolved. |

---

## 3. Decisions Log
| Date | Decision | Reason | Doc Updated? |
| :--- | :--- | :--- | :---: |
| 2026-11-06 | Choose Next.js 15 App Router as default framework | Native SSG, edge speed, built-in SEO metadata, and best compatibility with shadcn/ui and 21st.dev. | Yes ([TRD.md §2](file:///s:/sayim/GDG-web/brain/TRD.md#L30)) |
| 2026-11-06 | Zero-backend static JSON architecture | Initial static chapter site setup before dynamic admin/event operations were added. | Yes ([PRD.md §2](file:///s:/sayim/GDG-web/brain/PRD.md#L20)) |
| 2026-12-06 | Upgrade to MongoDB Atlas + Google Sheets Hybrid | Required for live RSVP caps, attendance QR check-in, Run Dev squads, and real-time 4-round relay sessions on Vercel. | Yes ([progress.md](file:///s:/sayim/GDG-web/brain/progress.md)) |
| 2026-12-06 | Manage events in codebase only (`all-events.ts`) | Prevents accidental admin deletions/edits; `/sm.admin` controls visibility (`hiddenOnSite`), RSVP, phase, schedules & certificates. | Yes ([progress.md](file:///s:/sayim/GDG-web/brain/progress.md)) |
| 2026-11-06 | Enforce exact App Name: `GDG on Campus BPPIMT` | Mandatory Google Developer Community branding compliance. | Yes ([Design.md §0](file:///s:/sayim/GDG-web/brain/Design.md#L10)) |
| 2026-11-06 | Eliminate Discord & Bevy terminology | User directive: Discord is not used on campus; Bevy is internal vendor terminology replaced with "Official Chapter Page". | Yes |
| 2026-11-06 | Strict Git Auto-Commit & Auto-Push Prohibition | User requested full manual control over commits and pushes. Agent must leave all work in local working tree. | Yes ([Rules.md §3](file:///s:/sayim/GDG-web/brain/Rules.md#L28)) |
| 2026-11-07 | Create Dedicated Independent `/events` and `/team` Pages | Navbar now routes directly to standalone subpages with "← Back to Home" navigation while preserving homepage scroll sections. | Yes ([AppFlow.md §2](file:///s:/sayim/GDG-web/brain/AppFlow.md#L45)) |
| 2026-11-07 | Purge 4 Pillars of AI Slop | User directive: Eliminated Pillsbury capsule badges, nested card inception, framer-motion scroll over-easing, neon glows, and glassmorphism in favor of authentic Google Material 3 flat design. | Yes ([Design.md §1](file:///s:/sayim/GDG-web/brain/Design.md#L40)) |
| 2026-11-07 | Exclusive Product Sans / Google Sans Typography | User directive: Installed local WOFF2 files in `/public/fonts/` and preloaded via `next/font/local` for 100% of the site typography. | Yes ([Design.md §3](file:///s:/sayim/GDG-web/brain/Design.md#L80)) |
| 2026-11-07 | Integrate Agentation Dev Feedback Tooling | Visual feedback toolbar mounted on localhost for real-time agent pair programming; strictly disabled in production builds. | Yes ([TRD.md §2](file:///s:/sayim/GDG-web/brain/TRD.md#L45)) |
| 2026-11-07 | Install Impeccable Design Quality Skill | Installed pbakaus/impeccable in `.gemini/skills/impeccable` and `.agents/skills/impeccable` to ensure strict out-of-distribution craft, typography discipline (Product Sans), and anti-slop quality assurance. | Yes |
