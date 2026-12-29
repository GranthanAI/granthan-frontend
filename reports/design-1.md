# Design 1: the approved design built into the app

Source: `docs/design/granthanai-design.html` (left untracked). Stack unchanged: React, Tailwind v4, the existing primitives.
The only new dependency is `@fontsource-variable/hanken-grotesk`.

## Checks

| Check | Result |
| --- | --- |
| Typecheck, lint | clean |
| Tests | 53 files, 903 passed |
| Production build | **fails on purpose**: 54 unfilled `[[...]]` placeholders in `src/content/legal`. `vite build --mode development` (as CI does) passes. No values were invented. |
| Sideways scrolling at 360px | 32 routes swept (public and signed in). Two problems found (composer menus and the answer action row) and fixed. |
| Keyboard only (mocked API) | sign up, send a message, open a branch, change plan: all pass |
| Text contrast | 24 token pairs in each theme, lowest 4.55 light and 4.58 dark |

### Lighthouse (local build, public API mocked, installed Chrome)

| Page | Device | Performance | Accessibility | Best practices | SEO |
| --- | --- | --- | --- | --- | --- |
| `/` | mobile | 91 | 100 | 96 | 100 |
| `/` | desktop | 92 | 100 | 96 | 100 |
| `/pricing` | mobile | **64 and 67** (two runs) | 100 | 96 | 100 |
| `/pricing` | desktop | 99 | 100 | 96 | 100 |

Pricing on a phone is slow because of blocking script time (0.9 to 1.3 s) on a throttled CPU. It was not investigated further.
The best-practices point lost everywhere is the expected 401 from the session check of a signed-out visitor.

### Bundle sizes (files a browser actually downloads)

| Who | JS raw / gzip | CSS raw / gzip |
| --- | --- | --- |
| Signed-out visitor, `/` | 589 / 194 kB | 62 / 14 kB |
| Signed-out visitor, `/pricing` | 613 / 204 kB | 62 / 14 kB |
| Signed in, new chat | 948 / 314 kB | 62 / 14 kB |
| Signed in, conversation with an answer | 1551 / 496 kB | 92 / 22 kB |

The home page's own chunk is 18 kB (6 kB gzip); the font is 35 kB. Visitors do not download the chat code.
Before the last fix a visitor downloaded 374 kB gzip: a hand-made `markdown` chunk in `vite.config.ts` had swallowed
React's JSX runtime, so every page pulled in the whole Markdown stack.

## YouTube flag

Off by default on both sides; nothing to set to keep it off.

- Frontend: `VITE_ENABLE_YOUTUBE` (renamed from `VITE_YOUTUBE_ENABLED`), read at build time.
- file-service: `YOUTUBE_ENABLED`, default `false`. Verified in code: create and retry answer 503 `YoutubeDisabled`. Not edited.
- To turn on: set both to `true` and rebuild the frontend.

## Differences from the design, and why

- **Rupee sign:** Hanken Grotesk has no ₹ glyph (checked in the fontsource package and in the design file itself), so it comes
  from the system font. Fixing it needs a second font, which the brief ruled out.
- **Colours:** the faint text colour (`ink-3`) is a little darker in light and lighter in dark than drawn; the drawn values
  were below 4.5:1 on some surfaces.
- **Home:** uses its own sample (a herb garden). Added sections the design did not have: modes and custom modes, memory,
  and a short list of other real features. Numbers there come from the billing API.
- **Pricing:** plan buttons keep their existing labels; "Save up to N%" sits beside the Yearly button, not inside it; cards
  and the comparison table keep every row the app had; "Which model should I use?" is kept; one extra question (custom modes).
- **Sidebar:** keeps the branch tree on every screen size (the design shows a flat list on desktop), search, row menus and email.
- **Right panel:** Tree is the first tab; it stays closed by default, as before. The "Branched from" line above the messages
  is not drawn; the Tree and Details tabs show the same thing.
- **Composer and header:** keep icons and every control the design left out.
- **Settings:** follow the design (own side menu, no chat history or header), with a Sign out button added.
- **Checkout:** no email field (the account or billing email is used, as before); keeps state, business name, GSTIN when
  registered, legal links and Cancel. A closed or failed payment shows as a message above the form, not a separate screen.
  After a failed confirmation there is no "start over" button, so nobody pays twice.
- **Billing:** usage shows messages and Advanced answers only (the API returns no "Think longer" or storage usage). Status,
  payment mode, allowances, credits and credit notes are kept. Receipts or Invoices follows `gst_registered`.
- **Scheduled change and suspended** (not drawn) use the same panel and message styles.
- **No `og:image`:** there is no picture file to point to.

## Modes and custom modes (added on request)

Described as they exist: Auto, Tutor, Code, Web search and Smart, plus your own custom modes (style, focus and format only).
They appear in a home section, in the pricing cards and table (limits from the API) and in the pricing questions.
Deep research is off by default and is not advertised.

## What the app has, and what happened to it

| Feature or element | In the design | What was done |
| --- | --- | --- |
| Branching, branch from selected text, inherited context | yes | restyled; shown on home |
| Branch tree (side panel), chat hierarchy window | partly | Tree tab added; window kept |
| Built-in modes, custom modes | no | kept; added to home and pricing |
| Model picker, Think longer, usage line | yes | restyled |
| Diagram-if-needed toggle, dictation, read aloud | no | kept, styled |
| File attach, pasted text as a file | yes | restyled |
| YouTube link | no | hidden behind the flag |
| Sources, follow-up suggestions, thumbs, copy, download, regenerate, continue | partly | kept, styled |
| Edit a sent message and its versions | no | kept |
| Artifacts, Files, Details, Notes tabs, stacked sections, resize | partly | kept |
| Rename, branch, delete, export, share dialogs | no | inherit the new dialog style |
| Temporary chats, search, load more | no | kept |
| Public shared page, shared links settings | yes / no | restyled / kept |
| Memory, documents, AI preferences, profile, security, sessions, delete account | no | same settings shell |
| Appearance, text style (your font choices still work) | no | same settings shell |
| Organisation settings, join page, staff admin area | no | inherit primitives (see below) |
| Connectors, agent tools | no | switched off; not advertised |
| Billing banners, limit notices, Pay as you Go, spend cap | no | kept; Pay as you Go only when the API lists it |
| Google sign-in, email verification, password reset | partly | same sign-in layout |
| Legal pages, not-found page | yes | restyled |

## For you to decide or know

- The pricing comparison table still has a "Manim videos: Unlimited" row, as before, although animations are off by default
  in llm-service. Turn Manim on or remove the row before launch.
- `src/content/legal/about.md` still mentions YouTube, and the comment in `file-service/.env.example` still says
  `VITE_YOUTUBE_ENABLED`. Neither was edited.
- Set `VITE_SITE_URL` for the production build; without it there is no sitemap and no `og:url`.
- A broken character in the settings page ("Loading" followed by an invalid byte) was there before and is fixed.

## Not verified

- Signed-in screens, keyboard flows and screenshots used a mocked API: no real account, chat message or payment.
  The Razorpay window and a real blocked pop-up were not exercised (unit tests cover the logic).
- Only Edge and Chrome on Windows; no Firefox, Safari, real phone or screen reader.
- Admin pages, organisation admin screens and a working invite page were not looked at one by one.

## Screenshots (`reports/design-1/`)

| Page | 1400 light | 1400 dark | 390 light | 390 dark |
| --- | --- | --- | --- | --- |
| Home | [view](design-1/home-1400-light.jpg) | [view](design-1/home-1400-dark.jpg) | [view](design-1/home-390-light.jpg) | [view](design-1/home-390-dark.jpg) |
| Pricing | [view](design-1/pricing-1400-light.jpg) | [view](design-1/pricing-1400-dark.jpg) | [view](design-1/pricing-390-light.jpg) | [view](design-1/pricing-390-dark.jpg) |
| Sign in | [view](design-1/signin-1400-light.jpg) | [view](design-1/signin-1400-dark.jpg) | [view](design-1/signin-390-light.jpg) | [view](design-1/signin-390-dark.jpg) |
| Chat | [view](design-1/chat-1400-light.jpg) | [view](design-1/chat-1400-dark.jpg) | [view](design-1/chat-390-light.jpg) | [view](design-1/chat-390-dark.jpg) |
| Billing | [view](design-1/billing-1400-light.jpg) | [view](design-1/billing-1400-dark.jpg) | [view](design-1/billing-390-light.jpg) | [view](design-1/billing-390-dark.jpg) |
| Checkout | [view](design-1/checkout-1400-light.jpg) | [view](design-1/checkout-1400-dark.jpg) | [view](design-1/checkout-390-light.jpg) | [view](design-1/checkout-390-dark.jpg) |

Also: [tree on a phone](design-1/tree-390-light.jpg), and billing when
[payment failed](design-1/billing-failed-1400-light.jpg), [ending](design-1/billing-ending-1400-light.jpg),
[free](design-1/billing-free-1400-light.jpg), [suspended](design-1/billing-susp-1400-light.jpg),
[plan change scheduled](design-1/billing-change-1400-light.jpg), and [checkout waiting](design-1/billing-wait-1400-light.jpg).

## Summary

1. The design is built across the app: font, colours, home, pricing, sign-in pages, legal, chat, billing, checkout, settings.
2. New: home page for signed-out visitors, `/checkout` page, Tree tab in the side panel, robots.txt and sitemap.
3. Behaviour, API calls and billing flow logic are unchanged; `useCheckoutFlow` was not touched.
4. 903 tests, typecheck and lint pass.
5. The production build still needs your legal details filled in.
6. Accessibility 100 on `/` and `/pricing`; performance 91 and 64 to 67 on mobile.
7. A visitor downloads 194 kB of JavaScript (gzip); the chat code stays out.
8. YouTube is off by default in both the frontend and file-service.
9. Check before launch: the Manim row on pricing and the rupee sign's system font.
10. Nothing was pushed.
