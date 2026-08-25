# Real-Time Admin Panel Updates — SSE Implementation Guide

> **Technology:** Server-Sent Events (SSE)
> **Backend:** NestJS (`@nestjs/event-emitter` + `@Sse()`)
> **Frontend:** Next.js (browser native `EventSource` API)
> **Scope:** Products page + Sellers page live badge & table updates

---

## Table of Contents

1. [Why SSE?](#1-why-sse)
2. [How It Works — Big Picture](#2-how-it-works--big-picture)
3. [Event Catalogue](#3-event-catalogue)
4. [Backend Implementation (NestJS)](#4-backend-implementation-nestjs)
5. [Frontend Implementation (Next.js)](#5-frontend-implementation-nextjs)
6. [Auth Flow](#6-auth-flow)
7. [What Updates in the UI](#7-what-updates-in-the-ui)
8. [Testing](#8-testing)
9. [Future Scaling with Redis](#9-future-scaling-with-redis)

---

## 1. Why SSE?

| | SSE ✅ | WebSockets | Polling |
|---|---|---|---|
| Direction | Server → Browser | Both ways | Browser → Server |
| Admin needs | Push only (server tells browser) | Overkill | Wasteful |
| Browser setup | Built-in `EventSource` API | Needs library | `setInterval` |
| HTTPS/Nginx | Works out of the box | Needs `wss://` upgrade config | Works |
| Auto-reconnect | Built-in | Manual | N/A |
| Complexity | Low | High | Low |

The admin panel only **receives** updates (new product pending, new seller registered). It never sends real-time commands back. SSE is the right tool.

---

## 2. How It Works — Big Picture

```
┌─────────────────────────────────────────────────────────────────┐
│  SELLER ACTION (on marketplace)                                 │
│                                                                 │
│  • Submits product for review   → status = PENDING             │
│  • Registers as seller          → status = PENDING             │
│  • Resubmits rejected product   → status = PENDING             │
└──────────────────────────┬──────────────────────────────────────┘
                           │ 1. DB write happens
                           ▼
┌─────────────────────────────────────────────────────────────────┐
│  NestJS Service Layer                                           │
│                                                                 │
│  After saving to DB:                                            │
│  this.eventEmitter.emit('admin.product.pending', { ...data })  │
└──────────────────────────┬──────────────────────────────────────┘
                           │ 2. In-process event fired
                           ▼
┌─────────────────────────────────────────────────────────────────┐
│  NestJS SSE Controller                                          │
│  GET /admin/events?token=<adminJwt>                             │
│                                                                 │
│  • Listens to EventEmitter                                      │
│  • Streams MessageEvent to every connected admin browser        │
└──────────────────────────┬──────────────────────────────────────┘
                           │ 3. HTTP chunked stream (text/event-stream)
                           │    persistent HTTP connection
                           ▼
┌─────────────────────────────────────────────────────────────────┐
│  Next.js Admin Panel Browser                                    │
│  https://admin-staging.portalvps.com                           │
│                                                                 │
│  useAdminEvents() hook (EventSource)                            │
│       │                                                         │
│       ├─ Updates tab badge counts (re-fetches statusCounts)     │
│       ├─ Refreshes table if admin is on the affected tab        │
│       └─ Shows toast notification                               │
└─────────────────────────────────────────────────────────────────┘
```

**Key rule:** When an SSE event arrives, the frontend does **not** just `+1` the badge. It **re-calls the existing API** (`GET /admin/products` or `GET /admin/sellers`) to get fresh `statusCounts`. This keeps all badges perfectly in sync even when multiple sellers act at the same time.

---

## 3. Event Catalogue

All events are prefixed with `admin.` and sent over the single SSE connection.

| Event Name | Trigger | Payload |
|---|---|---|
| `admin.product.pending` | Seller submits product for review | `{ id, productId, title, productType, sellerName, submittedAt }` |
| `admin.product.resubmitted` | Seller resubmits a rejected product | `{ id, productId, title, productType, sellerName, submittedAt }` |
| `admin.seller.pending` | New seller completes registration | `{ id, partnerId, storeName, email, submittedAt }` |
| `admin.seller.update_pending` | Seller submits account/store update | `{ id, partnerId, storeName, changedField, submittedAt }` |

**SSE message shape (what the browser receives):**
```json
{
  "event": "admin.product.pending",
  "data": {
    "id": "clx1abc123",
    "productId": "PR0000000071",
    "title": "Samsung Galaxy S25 Ultra",
    "productType": "SINGLE",
    "sellerName": "NETHMA_STORE",
    "submittedAt": "2026-07-22T10:30:00.000Z"
  }
}
```

---

## 4. Backend Implementation (NestJS)

### Step 1 — Install Event Emitter

```bash
npm install @nestjs/event-emitter
```

### Step 2 — Register in AppModule

```typescript
// app.module.ts
import { EventEmitterModule } from '@nestjs/event-emitter';

@Module({
  imports: [
    EventEmitterModule.forRoot({
      wildcard: true,   // enables 'admin.*' wildcard listening
      delimiter: '.',
    }),
    // ... other modules
  ],
})
export class AppModule {}
```

### Step 3 — Emit Events from Services

In **single-product.service.ts**, **variable-product.service.ts**, etc. — after saving a PENDING product:

```typescript
// Inject EventEmitter2 in the service constructor
constructor(
  private readonly prisma: PrismaService,
  private readonly eventEmitter: EventEmitter2,  // add this
) {}

// After product is saved with PENDING status:
this.eventEmitter.emit('admin.product.pending', {
  id: product.id,
  productId: product.productId,
  title: product.title,
  productType: product.productType,
  sellerName: seller.store?.storeName ?? null,
  submittedAt: new Date().toISOString(),
});
```

For **seller registration** — in seller auth/registration service after saving PENDING seller:

```typescript
this.eventEmitter.emit('admin.seller.pending', {
  id: seller.id,
  partnerId: seller.partnerId,
  storeName: seller.store?.storeName ?? null,
  email: seller.email,
  submittedAt: new Date().toISOString(),
});
```

### Step 4 — Auth Guard (reads token from query param)

`EventSource` in the browser **cannot set custom headers** (no `Authorization: Bearer ...`). The admin JWT must be passed as `?token=xxx`.

```typescript
// src/admin/guards/admin-query-token.guard.ts
import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';

@Injectable()
export class AdminQueryTokenGuard implements CanActivate {
  constructor(private readonly jwtService: JwtService) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    const token = req.query.token as string;

    if (!token) throw new UnauthorizedException('No token provided');

    try {
      const payload = this.jwtService.verify(token, {
        secret: process.env.ADMIN_JWT_SECRET,
      });
      req.admin = payload;
      return true;
    } catch {
      throw new UnauthorizedException('Invalid token');
    }
  }
}
```

### Step 5 — SSE Controller

```typescript
// src/admin/controllers/admin-events.controller.ts
import { Controller, Sse, UseGuards } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Observable, fromEvent } from 'rxjs';
import { map } from 'rxjs/operators';
import { AdminQueryTokenGuard } from '../guards/admin-query-token.guard';
import { MessageEvent } from '@nestjs/common';

@Controller('admin')
@UseGuards(AdminQueryTokenGuard)
export class AdminEventsController {
  constructor(private readonly eventEmitter: EventEmitter2) {}

  /**
   * GET /admin/events?token=<adminJwt>
   *
   * Persistent SSE stream. Admin browser connects once on page load
   * and receives push events for the lifetime of the browser session.
   */
  @Sse('events')
  stream(): Observable<MessageEvent> {
    return fromEvent(this.eventEmitter, 'admin.*').pipe(
      map((data: any) => ({
        type: data.event,   // e.g. "admin.product.pending"
        data: JSON.stringify(data),
      }))
    );
  }
}
```

> **Note:** Register `AdminEventsController` in the AdminModule.

### Step 6 — CORS

Ensure CORS allows the admin frontend origin:

```typescript
// main.ts
app.enableCors({
  origin: [
    'https://admin-staging.portalvps.com',
    'http://localhost:3001', // local dev
  ],
  credentials: true,
});
```

---

## 5. Frontend Implementation (Next.js)

### Step 1 — The `useAdminEvents` hook

Create this hook once. All pages that need live updates import it.

```typescript
// hooks/useAdminEvents.ts
import { useEffect } from 'react';

export interface AdminEvent {
  event: string;   // 'admin.product.pending' etc.
  id: string;
  productId?: string;
  title?: string;
  productType?: string;
  storeName?: string;
  partnerId?: string;
  sellerName?: string;
  submittedAt: string;
}

export function useAdminEvents(onEvent: (e: AdminEvent) => void) {
  useEffect(() => {
    const token = getAdminToken(); // read from cookie or localStorage
    if (!token) return;

    const url = `${process.env.NEXT_PUBLIC_API_URL}/admin/events?token=${token}`;
    const es = new EventSource(url);

    es.onmessage = (raw) => {
      try {
        const event: AdminEvent = JSON.parse(raw.data);
        onEvent(event);
      } catch {
        // ignore malformed events
      }
    };

    es.onerror = () => {
      // EventSource auto-reconnects every ~3 seconds — no action needed
    };

    return () => es.close(); // cleanup when component unmounts
  }, []);
}
```

### Step 2 — Products page

```typescript
// pages/admin/products/index.tsx (or app/admin/products/page.tsx)

export default function ProductsPage() {
  const [activeTab, setActiveTab] = useState('PENDING');
  const { data, refetch } = useQuery(['products', activeTab], fetchProducts);

  useAdminEvents((event) => {
    if (
      event.event === 'admin.product.pending' ||
      event.event === 'admin.product.resubmitted'
    ) {
      // Re-fetch to get updated statusCounts (all tab badges) + fresh table data
      refetch();

      // Show toast
      toast(`New product pending review: ${event.title}`);
    }
  });

  return (
    <div>
      {/* Tab badges come from data.statusCounts — auto-updates on refetch */}
      <Tab label={`Pending ${data?.statusCounts.pending}`} value="PENDING" />
      <Tab label={`Under Review ${data?.statusCounts.underReview}`} value="UNDER_REVIEW" />
      <Tab label={`Rejected ${data?.statusCounts.rejected}`} value="REJECTED" />
      <Tab label={`Approved ${data?.statusCounts.approved}`} value="APPROVED" />
      <Tab label={`Violations ${data?.statusCounts.violation}`} value="VIOLATION" />

      {/* Table re-renders automatically when data updates */}
      <ProductTable products={data?.products} />
    </div>
  );
}
```

### Step 3 — Sellers page

```typescript
// pages/admin/sellers/index.tsx

export default function SellersPage() {
  const [activeTab, setActiveTab] = useState('INCOMPLETE');
  const { data, refetch } = useQuery(['sellers', activeTab], fetchSellers);

  useAdminEvents((event) => {
    if (
      event.event === 'admin.seller.pending' ||
      event.event === 'admin.seller.update_pending'
    ) {
      refetch();
      toast(`New seller registration: ${event.storeName}`);
    }
  });

  return (
    <div>
      <Tab label={`Incomplete ${data?.statusCounts.incomplete}`} value="INCOMPLETE" />
      <Tab label={`Pending ${data?.statusCounts.pending}`} value="PENDING" />
      {/* ...other tabs */}
      <SellerTable sellers={data?.sellers} />
    </div>
  );
}
```

### Step 4 — Dashboard (optional notification bell)

The top-right notification bell (999+ in your screenshot) can also use this hook to increment live:

```typescript
// components/layout/AdminHeader.tsx
const [pendingCount, setPendingCount] = useState(initialCount);

useAdminEvents((event) => {
  if (event.event.startsWith('admin.')) {
    setPendingCount(c => c + 1);  // simple increment for the bell only
  }
});
```

---

## 6. Auth Flow

```
Admin logs in
    ↓
POST /admin/auth/login → receives { accessToken }
    ↓
Store accessToken in httpOnly cookie or localStorage
    ↓
Page loads → useAdminEvents hook runs
    ↓
new EventSource(`${API_URL}/admin/events?token=${accessToken}`)
    ↓
NestJS AdminQueryTokenGuard validates the token
    ↓
If valid → SSE stream opens (persistent connection)
If invalid → 401 → EventSource closes → no events received
```

> **Security note:** Using the JWT as a query param is standard practice for SSE/WebSocket auth. The token is protected by HTTPS in transit. On the NestJS side, validate expiry, signature, and role just like the normal Authorization header guard.

---

## 7. What Updates in the UI

### Products page (`/admin/products`)

| UI Element | Trigger Event | What happens |
|---|---|---|
| `Pending 17` badge | `admin.product.pending` | Refetch → badge becomes `18` |
| `Pending 17` badge | `admin.product.resubmitted` | Refetch → badge updates |
| Table (if on Pending tab) | `admin.product.pending` | New row appears at top |
| Toast notification | Any product event | "New product: PR0000000071 — Samsung..." |

### Sellers page (`/admin/sellers`)

| UI Element | Trigger Event | What happens |
|---|---|---|
| `Pending 1` badge | `admin.seller.pending` | Refetch → badge becomes `2` |
| `Updated` badge | `admin.seller.update_pending` | Refetch → badge increments |
| Table (if on affected tab) | Any seller event | New row appears |
| Toast notification | Any seller event | "New seller: TEST Store" |

---

## 8. Testing

### Test the SSE endpoint directly (curl)

```bash
# Get an admin token first, then:
curl -N -H "Accept: text/event-stream" \
  "http://localhost:3000/admin/events?token=<your-admin-jwt>"
```

You should see a persistent connection. When a seller submits a product in another tab, an event line appears:

```
data: {"event":"admin.product.pending","id":"clx1abc","title":"Test Product",...}
```

### Test in browser DevTools

1. Open Network tab in DevTools
2. Filter by `EventStream`
3. Open admin panel — you should see `/admin/events` as a persistent connection
4. Submit a product as a seller in another tab
5. See the event appear in the EventStream messages panel

---

## 9. Future Scaling with Redis

Currently: **one NestJS instance** — `EventEmitter2` works perfectly.

When you run **multiple NestJS instances** (horizontal scaling), EventEmitter only fires on the instance that handled the DB write. Other instances don't know about it.

**Fix:** Swap `EventEmitter2` for **Redis Pub/Sub** as the event bus.

```
Instance A handles product submit
    → publishes to Redis channel 'admin-events'
    → Instance A's SSE controller receives it ✓
    → Instance B's SSE controller also receives it ✓ (subscribed to same Redis channel)
    → All connected admin browsers get the event regardless of which instance they hit
```

You already have Redis from the Bull queue — this is just adding a Pub/Sub subscriber.

**Frontend change required:** None. The `EventSource` URL and hook stay identical.

**Backend change:** Replace `fromEvent(this.eventEmitter, 'admin.*')` with a Redis subscriber Observable. Everything else stays the same.

---

## Summary

| Step | Who does it | What |
|---|---|---|
| 1 | Backend dev | Install `@nestjs/event-emitter`, register in AppModule |
| 2 | Backend dev | Add `eventEmitter.emit(...)` calls in product/seller services |
| 3 | Backend dev | Create `AdminQueryTokenGuard` (reads `?token=`) |
| 4 | Backend dev | Create `AdminEventsController` with `@Sse('events')` |
| 5 | Backend dev | Add CORS origin for admin frontend URL |
| 6 | Frontend dev | Create `useAdminEvents()` hook |
| 7 | Frontend dev | Add hook to Products page → call `refetch()` on event |
| 8 | Frontend dev | Add hook to Sellers page → call `refetch()` on event |
| 9 | Frontend dev | Optional: update notification bell count |
