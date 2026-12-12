# Deploying Floorplan on Hostinger (Node.js Web Hosting + MySQL)

## 1. Prerequisites on Hostinger
1. Create a **Node.js Web Application** (Node.js 20+ or 22+) in hPanel.
2. Create a **MySQL / MariaDB database** in hPanel -> Databases -> Management and note:
   - `DB_HOST` (typically `127.0.0.1` or `localhost`)
   - `DB_NAME`
   - `DB_USER`
   - `DB_PASSWORD`

## 2. Package the Deployment Archive
Create a clean `.zip` from the project root with `package.json` directly at the archive root (excluding `node_modules/`, `client/node_modules/`, `client/dist/`, `.env*`, and `*.zip`):

```bash
zip -r floor-designer-deploy.zip . \
  -x "node_modules/*" \
  -x "client/node_modules/*" \
  -x "client/dist/*" \
  -x ".env" \
  -x ".env.*" \
  -x "*.zip" \
  -x "*.log" \
  -x ".DS_Store" \
  -x ".git/*"
```

## 3. Configure Environment Variables in hPanel
Set the following environment variables in your Hostinger Node.js app settings:

```env
NODE_ENV=production
DB_HOST=127.0.0.1
DB_PORT=3306
DB_NAME=your_hostinger_db_name
DB_USER=your_hostinger_db_user
DB_PASSWORD=your_hostinger_db_password
AUTO_INIT_SCHEMA=true
JWT_SECRET=<paste a 64-char random hex string from: openssl rand -hex 32>
COOKIE_SECURE=true
ALLOW_REGISTRATION=true
```

> Do not set `PORT` manually unless required; the server binds dynamically to `process.env.PORT || 8080`.

## 4. Build & Start Commands
- **Build Command:** `npm run build`
  (This runs `npm --prefix client install --include=dev && npm --prefix client run build` so Vite & TypeScript compile `client/dist/` even when `NODE_ENV=production`.)
- **Start Command:** `npm start`
  (`node server/src/server.js`)

## 5. Verification
Once started:
1. Visit `https://your-domain.com/api/health` and confirm `{"status":"ok","database":"connected"}`.
2. Open `https://your-domain.com/` to verify the Floorplan setup modal, units (`ft` default), and account registration/sign-in.
3. Optional: after creating your account, set `ALLOW_REGISTRATION=false` if you want a private workspace.
