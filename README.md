# Stremio Hub

A catalogue/discovery addon for Stremio.

## What V1 adds

- New Movie Releases
- New Series
- Trending Movies
- Trending Series
- Recommended Movies
- Recommended Series
- Popular Movies / Series
- Top Rated Movies / Series
- Hidden Gems
- Movie and Series genre filters

It intentionally does **not** provide streams. Your existing Stremio stream addons can handle playback.

## 1. Install Node.js

Use Node.js 18 or newer.

## 2. Get a TMDB token

Create a free TMDB account and get an **API Read Access Token** from your TMDB API settings.

## 3. Configure

Copy `.env.example` to `.env` and put your token in it:

```env
TMDB_API_TOKEN=your_token_here
PORT=7000
```

## 4. Run locally

```bash
npm install
npm start
```

The manifest will be:

```text
http://127.0.0.1:7000/manifest.json
```

Paste that URL into Stremio's Addons install field while testing on the same computer.

## 5. Deploy

For remote use, deploy the Node app to a host such as Render and set the `TMDB_API_TOKEN` environment variable there. Stremio requires remote addon URLs to use HTTPS.

Your deployed install URL will look like:

```text
https://YOUR-SERVICE.onrender.com/manifest.json
```

## Notes

TMDB list endpoints use TMDB IDs, while many Stremio playback addons work best with IMDb IDs. Stremio Hub therefore resolves each returned title to its IMDb ID before sending it to Stremio.

V1 recommendations are editorial/algorithmic (rating, popularity, recency and vote count). A future V2 can connect to Trakt or a custom profile to make recommendations personal.
