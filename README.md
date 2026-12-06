# UNBOUND website

A static site with no build step: plain HTML, CSS and JavaScript.

## Run it locally

From this folder, start any static server and open the address it prints:

```bash
python3 -m http.server 8000
# then open http://localhost:8000
```

or `npx serve .` if you have Node. Opening `index.html` by double-click mostly works too, but the calendar, voice clips and fonts behave best on a local server.

Useful switches for testing:

- `?static=1` shows every animation in its final state (for screenshots and print)
- `?talk=Your+question` opens the chat bar with that question asked
- `?dryrun=1` records form submissions in `window.__fwSent` instead of sending them

## Files

- `index.html`: the homepage (hero, roles strip, your team, story, what we do, services, why UNBOUND, manifesto, process, booking, footer)
- `contact/index.html`: contact page with a message form
- `css/site.css`: the base design system (grid, type, buttons, cards, calendar)
- `css/unbound.css`: UNBOUND palette and the new sections and motion
- `js/site.js`: nav, tabs, reveal-on-scroll, hanging profile cards (only run if a `#team` section exists), booking calendar, chat bar and voice agent, forms
- `js/unbound.js`: headline and word rotator, scroll-drawn story paths, compare toggle, manifesto highlight, scroll progress, magnetic buttons
- `assets/screens/`: the workspace screenshots (monthly report, content calendar, media strategy, PR tracker). They show demo data for a fictional sample brand and say so on the page; swap in real screens from client work when you have them, keeping the same file names and a 16:10 crop
- `assets/tools/`: platform logos for the tools strip, from Simple Icons (CC0). The logos remain trademarks of their owners; edit the list to match the tools you actually use
- `assets/voice/`: the voice agent's spoken answers, three phrasings per answer (`<id>.mp3`, `<id>-2.mp3`, `<id>-3.mp3`)

## Chat and voice agent

The Talk bar at the bottom answers common questions in text; the Voice button opens a hands-free conversation. Neither needs a backend.

- The answers and the questions they match are the `answers` list in the Talk block of `js/site.js`.
- The voice listens with the browser's own speech recognition (Chrome, Edge, Safari) and speaks with pre-recorded clips in `assets/voice/`, made with the open-source Kokoro voice (`af_heart`). The spoken wording is the `VOICE` object in the same file. If a clip is missing, the browser's built-in voice reads the text instead, so you can edit a line and it still speaks.
- `?voice=demo` opens the voice panel in a frozen demo state for screenshots.

## Palette

| Role | Name | Hex |
| --- | --- | --- |
| Primary | Ink | `#0A0A0B` |
| Primary | White | `#FFFFFF` |
| Primary | Flame | `#FF4A1C` |
| Primary | Ultraviolet | `#4F2BF5` |
| Secondary | Saffron | `#FFC23A` |
| Secondary | Lilac | `#CBBEFF` |
| Secondary | Mint | `#2DD4A7` |

Tokens live at the top of `css/site.css` (`--flame`, `--violet`, `--saffron`, `--lilac`, `--mint`).

## Things to swap in before going live

2. **Email address.** Every "Email us" link, booking invite and form uses `connect@weunbound.com`. To change it, search and replace it in `index.html`, `contact/index.html`, `llms.txt` and `js/site.js` (`SITE.emails` and `formTo`).
3. **Forms.** The contact form, newsletter sign-ups and booking notices go to `leadUrl` in `js/site.js`: a Google Apps Script web app (`tools/form-inbox.gs`) that saves each one to a Google Sheet called "UNBOUND website messages" and emails `connect@weunbound.com`, with Reply going to the visitor. To set it up: open script.google.com, start a new project, paste in `tools/form-inbox.gs`, run `setup` once and allow access (it creates the sheet and sends a test email), then Deploy → New deployment → Web app, execute as Me, access Anyone, and put the `/exec` address in `leadUrl`. Without `leadUrl`, the forms fall back to FormSubmit through `formTo`, which only works once its activation email has been clicked.
4. **Booking link.** The calendar works without a backend: it opens a Google Calendar invite to the team (`SITE.emails`). To use Cal.com or Calendly instead, paste the link into `bookingUrl` in `js/site.js`.

## Hosting on Cloudflare

The site is plain HTML with no build step, so Cloudflare Pages serves the repository as it is. No links point at a fixed domain, so it works on any domain.

1. **Point weunbound.com at Cloudflare.** The domain is registered at GoDaddy. In the Cloudflare dashboard, choose Add a domain, enter weunbound.com and pick the Free plan. Cloudflare shows two nameservers. In GoDaddy, open the domain, then DNS, then Nameservers, choose to use your own, and paste both in. Cloudflare emails you once it is active, usually within an hour.
2. **Create the Pages project.** Open Workers & Pages, then Create, then Pages, then Connect to Git. Pick this repository and the `main` branch. Leave the framework preset as None, the build command empty, and the output directory as `/`.
3. **Attach the domain.** In the project, open Custom domains and add `weunbound.com`, then `www.weunbound.com`. Cloudflare creates the DNS records and the SSL certificate.
4. **Turn off GitHub Pages** once the new domain works, in the repository's Settings, then Pages, so the site is not served in two places.

Every push to `main` deploys again on its own. `_headers` sets security headers and browser caching. `404.html` is used as the not-found page.

## Blog autopilot

The blog at `/blog/` is written by a daily bot that runs on GitHub Actions with Claude Code. Every morning it opens an issue with 5 keyword options. Reply with a number, check the preview link it posts, and the post goes live at 20:00 IST unless you reply `hold`. Setup steps, the daily flow and the safety rules are in `autopilot/README.md`.

## Case studies

`/case-studies/` lists the studies and `/case-studies/bootcampguide/` is the first one. Both pages, and every chart on them, are generated by `node tools/case-study/build.mjs` from `tools/case-study/bootcampguide.json`, a file of numbers derived from the client's Google Search Console export, sitemap and blog dates. Edit the JSON (or add a new one and a matching page function), run the build, and commit the output. Screenshots live in `assets/case-studies/<client>/`.
