# Product Q&A & Seller Ratings, Reviews & Questions — Feature Documentation

This document provides a comprehensive overview of the **Product Q&A** (Buyer-facing marketplace widget) and the **Seller Hub Ratings, Reviews & Questions** management feature implemented in `src/qa/`.

---

## Table of Contents

1. [Overview & Business Logic](#1-overview--business-logic)
2. [Architecture & Folder Structure](#2-architecture--folder-structure)
3. [Buyer-Facing API Endpoints](#3-buyer-facing-api-endpoints)
4. [Seller Hub API Endpoints](#4-seller-hub-api-endpoints)
5. [Business Logic & Display Rules](#5-business-logic--display-rules)
6. [Limitations & Boundaries](#6-limitations--boundaries)
7. [Database Schema & Relations](#7-database-schema--relations)

---

## 1. Overview & Business Logic

The **Product Q&A & Ratings** module bridges the gap between buyers asking pre-purchase questions on marketplace product pages and sellers managing their store performance and buyer engagements within the Seller Hub.

### Business Goals & User Flows
- **Buyer Flow**:
  1. A buyer views an approved product on the marketplace product details page.
  2. The Q&A widget displays the total number of questions (e.g. `Questions & Answers (213)`).
  3. The buyer can scroll through answered questions with masked user privacy (`J*** Doe`), timestamps, responder tags (`Portal` / `Seller`), and human-readable response times (`Within 5 minutes`, `Within 3 hours`, `After 2 days`).
  4. Authenticated buyers can ask new questions using the bottom input bar.
- **Seller Flow**:
  1. The seller accesses the **Ratings, Reviews & Questions** section in the Seller Hub.
  2. The dashboard summarizes performance metrics: **Average Seller Rating**, **Average Product Rating**, **Response Rate %**, **Average Response Time**, and **Pending Questions Count**.
  3. The seller can filter buyer questions by status (`PENDING`, `ANSWERED`, `ALL`) or product.
  4. The seller posts an answer to pending questions, which atomically changes question status to `ANSWERED` and makes the answer immediately visible on the marketplace product page.

---

## 2. Architecture & Folder Structure

The module lives in `src/qa/` and is registered in `app.module.ts` as `QaModule`.

```
src/qa/
├── qa.module.ts                         # NestJS module registering controllers and services
├── buyer/
│   ├── controllers/
│   │   └── product-qa.controller.ts     # Marketplace product page Q&A widget endpoints
│   ├── dto/
│   │   ├── ask-product-question.dto.ts  # Request body DTO for asking questions
│   │   ├── product-qa-query.dto.ts     # Query parameters for Q&A listing (page, limit)
│   │   └── product-question-response.dto.ts # Response DTOs (list, product header, item)
│   └── services/
│       └── product-qa.service.ts        # Buyer Q&A service logic
├── seller/
│   ├── controllers/
│   │   └── seller-qa.controller.ts      # Seller Hub Q&A and Ratings endpoints
│   ├── dto/
│   │   ├── answer-product-question.dto.ts # Request body DTO for answering questions
│   │   ├── dashboard-response.dto.ts    # Dashboard KPIs, star breakdown, top products
│   │   ├── rating-response.dto.ts       # Store & Product reviews list DTOs
│   │   ├── seller-qa-query.dto.ts       # Query filters (productId, status, page, limit)
│   │   └── seller-questions-response.dto.ts # Seller questions list response DTOs
│   └── services/
│       ├── seller-qa.service.ts         # Seller question listing & answering logic
│       └── seller-qa-stats.service.ts   # KPI calculation, aggregation & reviews logic
└── shared/
    ├── qa-display.ts                    # Name masking, response time label & minute calculators
    ├── qa-pagination.dto.ts             # Shared pagination metadata builder
    └── qa.types.ts                      # Prisma select specifications and mapping shapes
```

---

## 3. Buyer-Facing API Endpoints

### 3.1 List Product Questions & Answers
- **HTTP Method**: `GET`
- **Route**: `/marketplace/products/:productId/questions`
- **Auth**: `OptionalJwtAuthGuard` (accessible to anonymous and logged-in users)
- **Parameters**:
  - `productId` (path, required): Public `productId` (e.g., `PR0000000001`) or internal database ID.
  - `page` (query, optional): Default `1`.
  - `limit` (query, optional): Default `20`.
- **Response Structure**:
```json
{
  "product": {
    "id": "cmor123...",
    "productId": "PR0000000001",
    "title": "Samsung S25 Ultra AI Dual SIM Titanium Grey",
    "thumbnail": "https://storage.googleapis.com/.../thumb.png"
  },
  "total": 213,
  "questions": [
    {
      "id": "q123",
      "body": "Lorem Ipsum is simply dummy text of the printing industry?",
      "askerDisplayName": "J*** Doe",
      "askedAt": "2025-07-31T10:00:00.000Z",
      "status": "ANSWERED",
      "answer": {
        "body": "Text of the printing and typesetting industry standard dummy text.",
        "responderLabel": "Portal",
        "answeredAt": "2025-07-31T10:05:00.000Z",
        "responseTimeLabel": "Within 5 minutes"
      }
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 213,
    "totalPages": 11,
    "hasNext": true,
    "hasPrev": false
  }
}
```

### 3.2 Ask a Product Question
- **HTTP Method**: `POST`
- **Route**: `/marketplace/products/:productId/questions`
- **Auth**: `JwtAuthGuard` (requires authenticated buyer)
- **Request Body**:
```json
{
  "body": "Is this the official Middle East Version with local warranty?"
}
```
- **Response**: Returns the newly created question object in `PENDING` status.

---

## 4. Seller Hub API Endpoints

All seller hub endpoints require `SellerJwtAuthGuard` (Seller JWT token).

### 4.1 Ratings, Reviews & Questions Dashboard
- **HTTP Method**: `GET`
- **Route**: `/partners/ecommerce/qa/dashboard`
- **Response Structure**:
```json
{
  "stats": {
    "avgSellerRating": 4.5,
    "avgProductRating": 4.5,
    "responseRate": 80,
    "avgResponseMinutes": 5,
    "responseTimeLabel": "Within 5 minutes",
    "pendingQuestions": 18,
    "totalQuestions": 90,
    "totalAnswered": 72,
    "totalStoreReviews": 1500,
    "totalProductReviews": 3500
  },
  "sellerRatingBreakdown": [
    { "star": 5, "count": 215, "percentage": 75 },
    { "star": 4, "count": 155, "percentage": 55 },
    { "star": 3, "count": 100, "percentage": 35 },
    { "star": 2, "count": 50, "percentage": 27 },
    { "star": 1, "count": 25, "percentage": 5 }
  ],
  "productRatingBreakdown": [...],
  "topRatedProducts": [
    {
      "id": "prod123",
      "productId": "PR0000000001",
      "title": "Samsung S25 Ultra...",
      "thumbnail": "https://...",
      "avgRating": 4.8,
      "reviewCount": 1024
    }
  ]
}
```

### 4.2 List Questions (Seller View)
- **HTTP Method**: `GET`
- **Route**: `/partners/ecommerce/qa/questions`
- **Query Parameters**:
  - `productId` (optional): Filter questions for a specific seller product.
  - `status` (optional): `ALL` | `PENDING` | `ANSWERED`.
  - `page` & `limit`: Pagination parameters.

### 4.3 List Pending Unanswered Questions
- **HTTP Method**: `GET`
- **Route**: `/partners/ecommerce/qa/questions/pending`

### 4.4 Answer a Question
- **HTTP Method**: `POST`
- **Route**: `/partners/ecommerce/qa/questions/:questionId/answer`
- **Request Body**:
```json
{
  "body": "Yes, this is the 100% genuine Middle East Version with official warranty."
}
```

### 4.5 Store Ratings & Reviews List
- **HTTP Method**: `GET`
- **Route**: `/partners/ecommerce/qa/seller-ratings`

### 4.6 Product Ratings & Reviews List
- **HTTP Method**: `GET`
- **Route**: `/partners/ecommerce/qa/product-ratings`

---

## 5. Business Logic & Display Rules

1. **Approved Product Guard**: Questions can only be listed or created for products with `status = ProductStatus.APPROVED` and `availability = true`.
2. **Buyer Identity Privacy**: Buyer full names are masked via `maskUserName()` (e.g. `Jhon Doe` → `J*** Doe`). If empty, displays `Anonymous`.
3. **Responder Labeling**:
   - `AnswerResponderKind.SELLER` → Displayed as `"Seller"`.
   - `AnswerResponderKind.PORTAL` → Displayed as `"Portal"`.
4. **Human-Readable Response Time Labels**:
   - `0 to 5 mins` → `"Within 5 minutes"`
   - `< 60 mins` → `"Within N minutes"`
   - `< 24 hours` → `"Within N hours"`
   - `≥ 24 hours` → `"After N days"`
5. **Atomic Answer Transaction**: When a seller posts an answer, Prisma executes a `$transaction`:
   - Inserts `ProductAnswer` record.
   - Updates `ProductQuestion.status` from `PENDING` to `ANSWERED`.

---

## 6. Limitations & Boundaries

- **Product Ownership**: Sellers can only view and answer questions for products that belong to their specific seller account (`product.sellerId === req.user.id`).
- **Single Answer Constraint**: A question can only be answered once. If a seller attempts to answer an already-answered question, the service throws a `ConflictException('This question already has an answer')`.
- **Published Reviews Only**: Ratings and reviews lists filter for `status = ReviewVisibility.PUBLISHED`.
- **Validation Limits**: Question and answer text inputs require non-empty text strings (`@IsNotEmpty()`, trimmed).

---

## 7. Database Schema & Relations

```prisma
model ProductQuestion {
  id        String                @id @default(cuid())
  productId String
  userId    String
  body      String
  status    ProductQuestionStatus @default(PENDING)
  createdAt DateTime              @default(now())
  updatedAt DateTime              @updatedAt

  product Product        @relation(fields: [productId], references: [id])
  user    User           @relation(fields: [userId], references: [id])
  answer  ProductAnswer?
}

model ProductAnswer {
  id            String             @id @default(cuid())
  productId     String
  questionId    String             @unique
  sellerId      String?
  body          String
  responderKind AnswerResponderKind @default(SELLER)
  createdAt     DateTime           @default(now())

  question ProductQuestion @relation(fields: [questionId], references: [id])
  seller   SellerAccount?  @relation(fields: [sellerId], references: [id])
}

enum ProductQuestionStatus {
  PENDING
  ANSWERED
  REJECTED
}

enum AnswerResponderKind {
  SELLER
  PORTAL
  SYSTEM
}
```
