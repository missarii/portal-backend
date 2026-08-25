# Complete Setup Guide - E-Commerce Authentication API

## Prerequisites

Before you begin, ensure you have the following installed:

- **Node.js** (v20.0.0 or higher)
- **npm** (v10.0.0 or higher)
- **PostgreSQL** (v14 or higher)
- **Git** (optional, for version control)

## Step-by-Step Setup

### 1. Database Setup

#### Install PostgreSQL
If you haven't installed PostgreSQL yet:
- **Windows**: Download from https://www.postgresql.org/download/windows/
- **Mac**: `brew install postgresql`
- **Linux**: `sudo apt-get install postgresql`

#### Create Database
```bash
# Connect to PostgreSQL
psql -U postgres

# Create database
CREATE DATABASE portal_db;

# Create user (optional)
CREATE USER portal_user WITH PASSWORD 'your_password';
GRANT ALL PRIVILEGES ON DATABASE portal_db TO portal_user;

# Exit
\q
```

### 2. Project Setup

#### Install Dependencies
```bash
npm install
```

#### Configure Environment Variables
The `.env` file should already exist with these values:
```env
DATABASE_URL="postgresql://postgres:Maazin2001@localhost:5432/portal_db?schema=public"
JWT_SECRET=your-very-strong-secret-key-here-2025
JWT_EXPIRES_IN=7d
OTP_EXPIRES_IN_SECONDS=300
OTP_RESEND_COOLDOWN=60
NODE_ENV=development
DEFAULT_COUNTRY_CODE=LK
```

`NODE_ENV` is the app environment: `development` | `staging` | `production` (Swagger, Sentry tags, log shape). Set this on Coolify/hosting per environment.
**Important**: Update the `DATABASE_URL` with your PostgreSQL credentials:
- Replace `postgres` with your PostgreSQL username
- Replace `Maazin2001` with your PostgreSQL password
- Keep `portal_db` as the database name

### 3. Database Migration

#### Run Prisma Migrations
```bash
# Generate Prisma Client
npx prisma generate

# Run migrations to create tables
npx prisma migrate dev --name initial-setup
```

This will create:
- `users` table with all user fields
- `otps` table for OTP management
- Required enums (UserStatus, AuthMethod)

#### Verify Database
```bash
# Open Prisma Studio to view your database
npx prisma studio
```

This opens a browser interface at `http://localhost:5555` where you can view your tables.

### 4. Build and Run

#### Development Mode (with hot reload)
```bash
npm run start:dev
```

#### Production Mode
```bash
# Build the project
npm run build

# Start production server
npm run start:prod
```

The API will be available at: `http://localhost:3000`

### 5. Verify Installation

#### Check Server Status
Open your browser or use curl:
```bash
curl http://localhost:3000
```

You should see: `Hello World!`

#### Check API Routes
```bash
# Test signup endpoint
curl -X POST http://localhost:3000/auth/signup/mobile \
  -H "Content-Type: application/json" \
  -d '{"mobile":"771234567","termsAccepted":true}'
```

## Project Structure Overview

```
portal-nest/
├── src/
│   ├── auth/                    # Authentication module
│   │   ├── controllers/         # API endpoints
│   │   ├── dto/                 # Data validation
│   │   ├── guards/              # Route protection
│   │   ├── services/            # Business logic
│   │   └── strategies/          # JWT strategy
│   ├── prisma/                  # Database service
│   ├── app.module.ts            # Root module
│   └── main.ts                  # Entry point
├── prisma/
│   ├── schema.prisma            # Database schema
│   └── migrations/              # Migration history
├── generated/
│   └── prisma/                  # Generated Prisma Client
├── .env                         # Environment variables
├── package.json                 # Dependencies
└── tsconfig.json                # TypeScript config
```

## Testing the API

### Using the HTTP File
Open `test-api.http` in VS Code with the REST Client extension and click "Send Request" above each endpoint.

### Using Postman
1. Import the endpoints from `API_DOCUMENTATION.md`
2. Set base URL to `http://localhost:3000`
3. Follow the 3-step signup flow

### Using cURL
See examples in `API_DOCUMENTATION.md`

## Common Issues and Solutions

### Issue 1: Database Connection Error
```
Error: Can't reach database server
```

**Solution**:
- Verify PostgreSQL is running: `pg_isready`
- Check DATABASE_URL in `.env`
- Ensure database exists: `psql -U postgres -l`

### Issue 2: Port Already in Use
```
Error: listen EADDRINUSE: address already in use :::3000
```

**Solution**:
```bash
# Windows
netstat -ano | findstr :3000
taskkill /PID <PID> /F

# Mac/Linux
lsof -ti:3000 | xargs kill -9
```

Or change the port in `src/main.ts`:
```typescript
await app.listen(3001); // Use different port
```

### Issue 3: Prisma Client Not Generated
```
Error: Cannot find module '@prisma/client'
```

**Solution**:
```bash
npx prisma generate
npm run build
```

### Issue 4: Migration Conflicts
```
Error: Drift detected
```

**Solution**:
```bash
# Reset database (WARNING: deletes all data)
npx prisma migrate reset

# Or create new migration
npx prisma migrate dev --name fix-schema
```

## Development Workflow

### Making Schema Changes
1. Edit `prisma/schema.prisma`
2. Run `npx prisma migrate dev --name describe-change`
3. Prisma Client is auto-generated
4. Server auto-restarts (in dev mode)

### Adding New Endpoints
1. Create DTO in `src/auth/dto/`
2. Add method in service
3. Add route in controller
4. Test with `test-api.http`

### Checking Logs
The application logs to console. Watch for:
- `[NestFactory] Starting Nest application...`
- `Application is running on: http://localhost:3000`
- OTP codes (in development): `OTP for 771234567: 123456`

### Health endpoints (Uptime Kuma / Coolify)

Production API base URL: `https://<your-api-domain>`

The API exposes Terminus health checks:

| Endpoint | Purpose | Expected |
|----------|---------|----------|
| `GET /health` | Liveness — process is up | `200` |
| `GET /health/ready` | Readiness — PostgreSQL + Redis | `200` when dependencies are healthy, `503` otherwise |

**Uptime Kuma on Coolify (external monitoring):**

1. Deploy [Uptime Kuma](https://github.com/louislam/uptime-kuma) as a Coolify service (standalone + SQLite).
2. Access via Coolify domain **without** `:3001` (Coolify proxies port 80).
3. Add monitors:
   - `https://<your-api-domain>/health` (interval 60s)
   - `https://<your-api-domain>/health/ready` (optional, interval 60s)
4. Configure notifications (email, Telegram, Slack, or webhook).
5. In Coolify, set the NestJS service health check: path `/health`, port `3000`, scheme `http`, host `localhost`.

**Uptime Kuma extras (optional):**

- Public status page (e.g. `status.example.com`)
- SSL certificate expiry monitor on `<your-api-domain>`
- DNS monitor on `<your-api-domain>`
- Frontend monitors when live (e.g. `app.example.com`)

**Validation after deploy:**

- Stop the NestJS container → `/health` should fail → Uptime Kuma alerts within 1–2 minutes.
- Stop Redis or Postgres → `/health` still `200`, `/health/ready` returns `503`.

### GlitchTip error tracking (Sentry-compatible)

**Deploy on Coolify:**

1. Add **GlitchTip** from Coolify service catalog (standalone).
2. Assign domain + HTTPS, e.g. `errors.example.com`.
3. Create organization and project `portal-api`.
4. Copy the project **DSN**.

**Backend env vars (production Coolify service):**

```bash
SENTRY_DSN=https://<public-key>@errors.example.com/<project-id>
NODE_ENV=production
LOG_LEVEL=info
ENABLE_SENTRY_TEST=false
```

For staging Coolify, use `NODE_ENV=staging`.

See [.env.monitoring.example](.env.monitoring.example) for a template.

**Validate GlitchTip integration:**

1. Set `ENABLE_SENTRY_TEST=true` temporarily on production (or staging).
2. Redeploy, then: `curl https://<your-api-domain>/health/sentry-test`
3. Confirm the error appears in GlitchTip with stack trace and request URL.
4. Set `ENABLE_SENTRY_TEST=false` and redeploy.

**GlitchTip alerts:** Settings → Notifications → email/Telegram on new issues.

### Structured logging (nestjs-pino)

Production logs are JSON on stdout (Coolify captures container logs). Each request logs method, URL, status, duration, and `x-request-id`.

- Clients may send `x-request-id` header; the API echoes it in the response.
- Health endpoints (`/health`, `/health/ready`) are excluded from request auto-logging.

**Log level:** set `LOG_LEVEL=info` in production, `debug` in development.

### Prometheus + Grafana + Loki (metrics & log search)

Config lives in [`monitoring/`](../monitoring/) — Docker Compose stack for your VPS.

**What you get:**

| Service | Port | Purpose |
|---------|------|---------|
| Prometheus | 9090 | Scrapes `/metrics`, node-exporter |
| Grafana | 3030 | Dashboards (Prometheus + Loki pre-wired) |
| Loki | 3100 | Log storage (30-day retention) |
| Promtail | internal | Ships Docker container logs → Loki |
| node-exporter | 9100 | VPS CPU, RAM, disk metrics |

**Step 1 — Enable metrics on the NestJS backend (Coolify env):**

```bash
METRICS_ENABLED=true
METRICS_TOKEN=<same-token-used-in-prometheus-yml>
```

Generate token: `openssl rand -hex 32`

The `/metrics` endpoint returns **404** unless `METRICS_ENABLED=true` and the request includes `Authorization: Bearer <METRICS_TOKEN>`.

**Step 2 — Deploy the monitoring stack on Coolify (Docker Compose Empty):**

1. Coolify → **+ New Resource** → **Docker Compose Empty**
2. Name it `Portal Monitoring`
3. Click **Edit Compose File**
4. Paste the entire contents of [`monitoring/docker-compose.coolify.yml`](../monitoring/docker-compose.coolify.yml) — all configs embedded, no separate folders
5. **Environment Variables** on this stack (Coolify UI only — do not commit secrets):
   ```bash
   GRAFANA_ADMIN_PASSWORD=<strong-password>
   METRICS_TOKEN=<same-as-backend-METRICS_TOKEN>
   NESTJS_METRICS_HOST=<your-public-api-hostname>
   ```
6. **Deploy** (no need to connect to the backend Docker network — Prometheus scrapes `https://<NESTJS_METRICS_HOST>/metrics`)

The compose file uses `${METRICS_TOKEN}` and `${NESTJS_METRICS_HOST}` placeholders — safe to commit to git.

For local/Git deploys with separate config files, use [`monitoring/docker-compose.yml`](../monitoring/docker-compose.yml) instead.

**Step 3 — Access Grafana:**

- URL: `http://<vps-ip>:3030` or assign domain `grafana.example.com` + HTTPS in Coolify
- Login: `admin` / your `GRAFANA_ADMIN_PASSWORD`
- Datasources **Prometheus** and **Loki** are auto-provisioned

**Step 4 — Import dashboards (Grafana UI):**

Import [`monitoring/grafana/dashboards/portal-operations.json`](../monitoring/grafana/dashboards/portal-operations.json) via **Dashboards → Import** (or redeploy the local compose stack — dashboards auto-load from provisioning).

| Dashboard | ID | Use for |
|-----------|-----|---------|
| Portal.lk Operations | [`portal-operations.json`](../monitoring/grafana/dashboards/portal-operations.json) | VPS + API overview |
| Portal API Detail | [`portal-api-detail.json`](../monitoring/grafana/dashboards/portal-api-detail.json) | API traffic, latency, errors, Node.js runtime |
| Portal API Request Log | [`portal-api-logs.json`](../monitoring/grafana/dashboards/portal-api-logs.json) | Per-request log stream from Loki (method, URL, status, timing, request ID) — select **Loki** on import |
| Portal Alerts Overview | [`portal-alerts-overview.json`](../monitoring/grafana/dashboards/portal-alerts-overview.json) | Live values for alert rule metrics — import into **Portal Alerts** folder |
| Node Exporter Full | 1860 | Extra VPS detail |

**Step 5 — Grafana alerts (auto-provisioned):**

Five alert rules load from provisioning on redeploy (folder **Portal Alerts**):

| Alert | Threshold | Duration |
|-------|-----------|----------|
| Portal API metrics target down | `up{job="nestjs-api"} < 1` | 2m |
| High VPS CPU | > 80% | 5m |
| High VPS memory | > 90% | 5m |
| High VPS disk | > 90% | 5m |
| API 5xx rate | > 0.05 req/s | 5m |

To receive notifications: **Alerting → Contact points → New** (email, Slack, Telegram, or webhook), then **Notification policies** → route alerts to that contact point. Email requires SMTP env vars on the Grafana service (`GF_SMTP_*`).

**Step 6 — Search logs in Grafana (Loki):**

```logql
{container=~".*portal.*"} |= "error"
{container=~".*portal.*"} | json | req_url != ""
```

Pino JSON logs from the NestJS container are picked up automatically by Promtail via Docker.

**Security:**

- Do **not** expose ports 9090, 9100, or 3100 publicly — Grafana only (with auth)
- Keep `METRICS_TOKEN` secret; never expose `/metrics` without bearer token
- Do not add 9090/9100/3100 to VPS firewall public rules

**Validate:**

```bash
curl -H "Authorization: Bearer YOUR_METRICS_TOKEN" http://localhost:3000/metrics
```

Should return Prometheus text metrics including `http_requests_total` and `nodejs_*`.

**Alert examples:** CPU > 80% for 5 min, API 5xx rate > 0.05 req/s — provisioned automatically (see Step 5 above).

## Security Checklist

Before deploying to production:

- [ ] Change `JWT_SECRET` to a strong random string
- [ ] Update `DATABASE_URL` with production credentials
- [ ] Set `NODE_ENV=production`
- [ ] Enable HTTPS
- [ ] Integrate real SMS gateway for OTP
- [ ] Add rate limiting
- [ ] Enable CORS with specific origins
- [ ] Set up Uptime Kuma monitors for `https://<your-api-domain>/health`
- [ ] Deploy GlitchTip and set `SENTRY_DSN` on production backend
- [ ] Set `LOG_LEVEL=info` for production JSON logging
- [ ] Deploy Prometheus/Grafana/Loki stack from `monitoring/docker-compose.yml`
- [ ] Set `METRICS_ENABLED=true` and `METRICS_TOKEN` on production backend
- [ ] Regular database backups
- [ ] Update all dependencies

## Next Steps

1. **Integrate SMS Gateway**: Replace console.log in `otp.service.ts` with actual SMS service
2. **Add Login**: Create login endpoint with mobile/password
3. **Password Reset**: Implement forgot password flow
4. **Email Verification**: Add email verification process
5. **User Profile**: Create endpoints to update user information
6. **Admin Panel**: Build admin routes for user management

## Useful Commands

```bash
# Development
npm run start:dev          # Start with hot reload
npm run build              # Build for production
npm run start:prod         # Run production build

# Database
npx prisma studio          # Open database GUI
npx prisma migrate dev     # Create new migration
npx prisma migrate reset   # Reset database
npx prisma generate        # Generate Prisma Client
npx prisma db push         # Push schema without migration

# Code Quality
npm run lint               # Run ESLint
npm run format             # Format with Prettier
npm run test               # Run tests
npm run test:e2e           # Run e2e tests
```

## Support and Resources

- **NestJS Documentation**: https://docs.nestjs.com
- **Prisma Documentation**: https://www.prisma.io/docs
- **PostgreSQL Documentation**: https://www.postgresql.org/docs
- **JWT Documentation**: https://jwt.io

## Troubleshooting

If you encounter any issues:

1. Check the console logs for error messages
2. Verify all environment variables are set correctly
3. Ensure PostgreSQL is running
4. Try rebuilding: `npm run build`
5. Clear node_modules and reinstall: `rm -rf node_modules && npm install`
6. Check Prisma Client is generated: `ls generated/prisma`

For additional help, refer to `API_DOCUMENTATION.md` for detailed API specifications.
