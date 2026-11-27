# SORTIE

Daily sorties from the build bay: a field log of what I build, break and fix every day.

**Live:** https://USERNAME.github.io/sortie

## How it works

- `content/missions/*.md` holds one Markdown file per day (a **mission**). Copy `_TEMPLATE.md` to start one.
- `content/campaigns.json` groups missions into multi-day deep dives (**campaigns**). When a campaign is `complete`, the Campaigns page generates an X thread draft with links to every mission.
- `content/dossier.md` is the about/hire-me page.
- `site.config.json` holds name, links, the site URL and the open-to-work flag.
- Push to `main` and GitHub Actions builds `dist/` and deploys it to GitHub Pages.

## Setup (once)

1. Create a public repo named `sortie` and push this folder to `main`.
2. Go to repo **Settings → Pages → Source: GitHub Actions**.
3. Replace `USERNAME` in `site.config.json` and this README with your GitHub handle.

## Local preview

```bash
npm ci
npm run preview
```

## Theme

An original late-90s mech-command console in the Yellow Summer palette. All sound effects are synthesized in the browser with WebAudio; no game assets are used. Keys: `1`–`4` menu, `M` sound, `P` plain reading mode (also good for recruiters).
