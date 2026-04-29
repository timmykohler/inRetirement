# Longevity Retirement Calculator

A Vite + React single-page app that estimates retirement longevity using 1,000 Monte Carlo-style annual return simulations.

## Local setup

```bash
npm install
npm run dev
```

Open the local URL printed by Vite, usually:

```text
http://localhost:5173
```

## Production build check

```bash
npm run build
npm run preview
```

## GitHub Pages

This repo includes `.github/workflows/deploy.yml` for GitHub Pages deployment through GitHub Actions.

After pushing to GitHub, go to:

```text
Settings > Pages > Build and deployment > Source > GitHub Actions
```

Then push to `main` and the workflow will publish the site.
