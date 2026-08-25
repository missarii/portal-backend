import { AnswerResponderKind, Prisma } from '@prisma/client';
import { maskUserName, responseTimeLabel } from './qa-display';

/**
 * Light product header (id, productId, title + primary thumbnail) shared by the
 * buyer product-page Q&A widget and the seller "Questions & Answers" lists.
 */
export const QA_PRODUCT_SUMMARY_SELECT = {
  id: true,
  productId: true,
  title: true,
  images: {
    where: { isPrimary: true },
    take: 1,
    select: {
      mediaFile: { select: { s3Url: true, thumbnailUrl: true } },
    },
  },
} satisfies Prisma.ProductSelect;

export type QaProductSummary = Prisma.ProductGetPayload<{
  select: typeof QA_PRODUCT_SUMMARY_SELECT;
}>;

/**
 * Question + answer select shared by the buyer widget, the seller Q&A list and
 * the seller pending-questions list.
 */
export const QA_QUESTION_SELECT = {
  id: true,
  body: true,
  status: true,
  createdAt: true,
  product: { select: QA_PRODUCT_SUMMARY_SELECT },
  user: { select: { fullName: true } },
  answer: {
    select: {
      body: true,
      responderKind: true,
      createdAt: true,
    },
  },
} satisfies Prisma.ProductQuestionSelect;

export type QaQuestionRecord = Prisma.ProductQuestionGetPayload<{
  select: typeof QA_QUESTION_SELECT;
}>;

export interface QaProductHeaderShape {
  id: string;
  productId: string | null;
  title: string;
  thumbnail: string | null;
}

export function mapProductHeader(product: QaProductSummary): QaProductHeaderShape {
  const mediaFile = product.images?.[0]?.mediaFile;
  return {
    id: product.id,
    productId: product.productId ?? null,
    title: product.title,
    thumbnail: mediaFile?.s3Url || mediaFile?.thumbnailUrl || null,
  };
}

export interface QaAnswerShape {
  body: string;
  responderLabel: string;
  answeredAt: Date;
  responseTimeLabel: string;
}

export interface QaQuestionItemShape {
  id: string;
  body: string;
  askerDisplayName: string;
  askedAt: Date;
  status: string;
  answer: QaAnswerShape | null;
}

export function mapQuestionItem(row: QaQuestionRecord): QaQuestionItemShape {
  const askerDisplayName = maskUserName(row.user?.fullName);
  return {
    id: row.id,
    body: row.body,
    askerDisplayName,
    askedAt: row.createdAt,
    status: row.status,
    answer: row.answer
      ? {
          body: row.answer.body,
          responderLabel:
            row.answer.responderKind === AnswerResponderKind.PORTAL ? 'Portal' : 'Seller',
          answeredAt: row.answer.createdAt,
          responseTimeLabel: responseTimeLabel(row.createdAt, row.answer.createdAt),
        }
      : null,
  };
}

/** Picks the reviewer/asker avatar initial label — mirrors the seller review thumbnails. */
export function initialLabel(fullName: string | null | undefined): string {
  const name = (fullName ?? '').trim();
  return name ? name[0].toUpperCase() : 'U';
}