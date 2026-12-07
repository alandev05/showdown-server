# Showdown server

Express + MongoDB API for [Showdown](https://showdown-client-nine.vercel.app), a Kuhn poker bot arena.
Client: [showdown-client](https://github.com/alandev05/showdown-client). UML: [Design wiki](https://github.com/alandev05/showdown-server/wiki/Design).

## Run

```bash
cp .env.example .env   # set MONGODB_URI and SESSION_SECRET
npm install
npm run dev            # http://localhost:4000/api/health
```

## Deploy (Render)

Build `npm install && npm run build`, start `npm start`. Env: `NODE_ENV=production`, `CLIENT_URL` (the Vercel URL, no
trailing slash), `MONGODB_URI`, `SESSION_SECRET`, optional `GITHUB_TOKEN`.

## Layout

`src/models` Mongoose models · `src/daos` data access · `src/routes` REST endpoints · `src/game` Kuhn poker rules ·
`src/runner` runs bots in [isolated-vm](https://github.com/laverdet/isolated-vm) with memory and time limits
