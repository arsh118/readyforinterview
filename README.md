# Ready for Interview

AI mock interview application with a React/Vite client and Express/MongoDB API.

## Local development

Install dependencies from the repository root with `npm install`. Start the API and client in separate terminals with `npm run dev:server` and `npm run dev:client`.

The API reads its local settings from `server/.env`; copy `server/.env.example` to that path and fill in the values. The Vite development server proxies `/api` requests to `http://localhost:5001`.

## Production deployment

The root npm workspace builds the client, while `api/index.js` exposes the Express API as a Vercel Function. `vercel.json` publishes the Vite output and sends app routes to the SPA entry point.

Configure these variables in the Vercel project before using the API:

- `NODE_ENV=production`
- `CLIENT_URL=https://readyforinterview.vercel.app`
- `MONGODB_URI` with a rotated MongoDB connection string
- `JWT_SECRET` and `JWT_EXPIRES_IN`
- `GEMINI_API_KEY`
- `MURF_API_KEY` and `ASSEMBLYAI_API_KEY` when those providers are enabled

Never commit `.env` files or provider credentials. `server/.env.example` contains names only.
