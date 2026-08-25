import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import * as nodemailer from 'nodemailer';
import { Transporter } from 'nodemailer';

@Injectable()
export class SellerOrderEmailsService {
  private readonly logger = new Logger(SellerOrderEmailsService.name);
  private transporter: Transporter;

  constructor(private readonly prisma: PrismaService) {
    this.transporter = nodemailer.createTransport({
      host: process.env.ZEPTOMAIL_SMTP_HOST || 'smtp.zeptomail.com',
      port: parseInt(process.env.ZEPTOMAIL_SMTP_PORT || '587', 10),
      secure: false,
      auth: {
        user: process.env.ZEPTOMAIL_SMTP_USER,
        pass: process.env.ZEPTOMAIL_SMTP_PASS,
      },
    });
  }
// ──────────────────────────────────────────────
  // Private helpers
  // ──────────────────────────────────────────────

  /**
   * Look up the seller's email and store name from an order.
   * Returns null if not found (so callers can skip sending).
   */
  private async getSellerFromOrder(
    orderId: string,
  ): Promise<{ email: string; storeName: string } | null> {
    const order = await this.prisma.order.findFirst({
      where: { OR: [{ id: orderId }, { orderId: orderId }] },
      select: {
        seller: {
          select: { email: true, store: { select: { storeName: true } } },
        },
      },
    });
    if (!order?.seller?.email) {
      this.logger.warn(
        `Cannot send seller email: seller email not found for order ${orderId}`,
      );
      return null;
    }
    return {
      email: order.seller.email,
      storeName: order.seller.store?.storeName || 'Seller',
    };
  }

  /**
   * Common send logic: check dev mode, resolve seller, build HTML, send.
   */
  private async sendToSeller(
    orderId: string,
    subject: string,
    title: string,
    bodyContent: string,
  ): Promise<void> {
    try {
      if (
        !process.env.ZEPTOMAIL_SMTP_USER ||
        !process.env.ZEPTOMAIL_SMTP_PASS
      ) {
        this.logger.log(
          `[DEV MODE] Seller email "${subject}" would be sent for order ${orderId}`,
        );
        return;
      }

      const seller = await this.getSellerFromOrder(orderId);
      if (!seller) return;

      const html = this.buildBaseHtml(title, seller.storeName, bodyContent);

      const mailOptions = {
        from: process.env.MAIL_FROM || 'Portal <noreply@portal.lk>',
        to: seller.email,
        subject,
        html,
      };

      this.logger.log(
        `Sending seller email to ${seller.email} for order ${orderId}: "${subject}"`,
      );

      const info = await this.transporter.sendMail(mailOptions);
      if (info.accepted && info.accepted.length > 0) {
        this.logger.log(
          `Seller email sent successfully to ${seller.email} for order ${orderId}`,
        );
      }
    } catch (error) {
      this.logger.error(
        `Failed to send seller email for order ${orderId} ("${subject}"): ${error.message}`,
      );
    }
  }
private buildBaseHtml(title: string, sellerName: string, bodyContent: string): string {
    return `
<!DOCTYPE html>
<html><head><meta charset="utf-8"><meta name="viewport" content="initial-scale=1,width=device-width">
<meta name="color-scheme" content="light dark">
<style>
*{margin:0;padding:0;box-sizing:border-box}
body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;background:#f5f5f5;padding:24px 16px}
.email-wrapper{max-width:560px;margin:0 auto}
.email-template{background:#fff;border:1px solid #e2e8f0;border-radius:12px;box-shadow:0 1px 2px rgba(0,0,0,.05);overflow:hidden}
.header{background:#6b53ff;padding:16px;text-align:center;border-radius:12px 12px 0 0}
.header img{max-width:160px}
.content-wrapper{padding:24px 24px 0}
.title{margin:0 0 24px;font-size:30px;letter-spacing:-.01em;line-height:105%;color:#0b121f;font-weight:bold}
.text{margin:0 0 16px;font-size:18px;letter-spacing:.01em;line-height:135%;color:#4b5563}
.text strong{color:#0b121f}
.divider{height:1px;background:#e2e8f0;margin:0 0 28px}
.section{margin:0 0 28px}
.section-title{font-size:18px;font-weight:600;color:#0b121f;letter-spacing:.01em;margin:0 0 12px}
.info-line{margin:0 0 6px;font-size:16px;color:#4b5563;line-height:135%}
.info-line:last-child{margin-bottom:0}
.order-item{display:table;width:100%;margin-bottom:16px;padding-bottom:16px;border-bottom:1px solid #e2e8f0}
.order-item:last-child{border-bottom:none;margin-bottom:0;padding-bottom:0}
.item-image{display:table-cell;width:72px;min-width:72px;height:72px;border-radius:8px;object-fit:cover;vertical-align:top}
.item-image-placeholder{background:#f5f5f5}
.item-details{display:table-cell;vertical-align:top;padding-left:16px}
.item-name{margin:0 0 6px;font-size:16px;font-weight:600;color:#0b121f;line-height:135%}
.item-variant{margin:0 0 2px;font-size:14px;color:#6b7280;line-height:135%}
.item-variant-label{color:#4b5563;font-weight:500}
.item-price{margin:8px 0 0;font-size:16px;font-weight:600;color:#6b53ff}
.item-qty{margin:2px 0 0;font-size:14px;color:#6b7280}
.summary-row{display:table;width:100%;margin:0 0 12px;font-size:16px;color:#0b121f}
.summary-row:last-child{margin-bottom:0}
.summary-label{display:table-cell;text-align:left;padding-right:12px}
.summary-value{display:table-cell;text-align:right;white-space:nowrap}
.summary-total{display:table;width:100%;padding-top:12px;margin-top:4px;border-top:1px solid #e2e8f0}
.summary-total-label{display:table-cell;text-align:left;font-size:18px;font-weight:600;color:#0b121f}
.summary-total-value{display:table-cell;text-align:right;font-size:22px;font-weight:bold;color:#0b121f}
.badge{display:inline-block;background:#f5f5f5;border-radius:999px;padding:4px 12px;font-size:13px;font-weight:500;color:#0b121f}
.badge-accepted{background:#d1fae5;color:#065f46}
.badge-rejected{background:#fee2e2;color:#991b1b}
.badge-cancelled{background:#f5f5f5;color:#6b7280}
.help-row{display:table;width:100%}
.help-text{display:table-cell;vertical-align:middle}
.help-btn-cell{display:table-cell;vertical-align:middle;text-align:right;white-space:nowrap;width:1%}
.btn-outline{display:inline-block;border:1px solid #6b53ff;color:#6b53ff!important;text-decoration:none;font-size:15px;font-weight:600;padding:10px 22px;border-radius:8px;margin-left:16px}
.signature{margin-top:4px}
.signature-text{margin:0 0 6px;font-size:18px;letter-spacing:.02em;line-height:130%;color:#4b5563}
.signature-name{margin:0;font-size:18px;letter-spacing:.02em;line-height:130%;color:#0b121f;font-weight:500}
.footer{text-align:center;padding:16px 24px 24px;margin-top:0}
.app-title{font-size:14px;font-weight:400;color:#0b121f;margin-bottom:16px}
.app-links{text-align:center;margin:20px 0;white-space:nowrap}
.app-links a{display:inline-block;text-decoration:none;margin:0 8px}
.app-links img{max-height:40px;width:auto;max-width:42vw;vertical-align:middle}
.footer-title{margin:24px 0 16px;font-size:14px;font-weight:600;text-transform:capitalize;color:#0b121f}
.social-links{text-align:center;margin:20px 0}
.social-links a{text-decoration:none;margin:0 5px;display:inline-block}
.social-links img{width:24px;height:24px;vertical-align:middle}
.legal-links{margin:0 0 8px}
.legal-links a{color:#4b5563;text-decoration:none;font-size:12px;padding:0 8px}
.copyright{margin:0;font-size:14px;text-transform:capitalize;color:#4b5563;background:#f5f5f5;width:100%;padding:10px 0;text-align:center;border-top:1px solid #e2e8f0}
@media(prefers-color-scheme:dark){
.email-template{border-color:#3a3a3c!important}
.title{color:#fff!important}
.text{color:#b4b4b8!important}
.text strong{color:#fff!important}
.divider{background:#3a3a3c!important}
.section-title{color:#fff!important}
.info-line{color:#b4b4b8!important}
.item-image-placeholder{background:#2c2c2e!important}
.item-name{color:#fff!important}
.item-variant{color:#9a9aa0!important}
.item-variant-label{color:#b4b4b8!important}
.item-price{color:#8b7cff!important}
.item-qty{color:#9a9aa0!important}
.summary-row{color:#fff!important}
.summary-total{border-top-color:#3a3a3c!important}
.summary-total-label,.summary-total-value{color:#fff!important}
.badge{background:#2c2c2e!important;color:#fff!important}
.badge-accepted{background:#064e3b!important;color:#a7f3d0!important}
.badge-rejected{background:#7f1d1d!important;color:#fecaca!important}
.badge-cancelled{background:#2c2c2e!important;color:#9a9aa0!important}
.btn-outline{color:#8b7cff!important;border-color:#8b7cff!important}
.signature-text{color:#b4b4b8!important}
.signature-name{color:#fff!important}
.app-title{color:#fff!important}
.footer-title{color:#fff!important}
.legal-links a{color:#b4b4b8!important}
.copyright{color:#b4b4b8!important;background:#2c2c2e!important;border-top-color:#3a3a3c!important}}
</style></head>
<body><div class="email-wrapper"><div class="email-template">
<div class="header"><img src="https://media.portal.lk/General/Public/Portal%20Logo%20White%20PNG.png" alt="Portal Logo" style="max-width:160px"></div>
<div class="content-wrapper">
<h1 class="title">${title}</h1>
<p class="text">Hi ${sellerName},</p>
${bodyContent}
<div class="divider"></div>
<div class="help-row">
<div class="help-text"><p class="info-line" style="font-size:16px;font-weight:600;color:#0b121f;margin-bottom:4px">Need Help with Your Order?</p><p class="info-line">If you have any questions about your order, our customer care team is here to help you.</p></div>
<div class="help-btn-cell"><a href="mailto:help@portal.lk" class="btn-outline">Contact Us</a></div>
</div>
<div class="signature"><p class="signature-text">Thank you,</p><p class="signature-name">Team Portal</p></div>
</div>
<div class="footer">
<div class="divider"></div>
<p class="app-title">Step Into Portal, Download the App</p>
<div class="app-links"><a href="https://www.facebook.com/Portaldotlk" target="_blank"><img src="https://media.portal.lk/General/Public/App%20Store.png" alt="App Store"></a><a href="https://play.google.com/store/apps/details?id=lk.portal.app" target="_blank"><img src="https://media.portal.lk/General/Public/Play%20Store.png" alt="Play Store"></a></div>
<p class="footer-title">Follow Portal's Journey</p>
<div class="social-links">
<a href="https://www.facebook.com/Portaldotlk" target="_blank"><img src="https://media.portal.lk/General/Public/facebook-02.png" alt="Facebook"></a>
<a href="https://www.instagram.com/portaldotlk/" target="_blank"><img src="https://media.portal.lk/General/Public/instagram.png" alt="Instagram"></a>
<a href="https://x.com/Portaldotlk" target="_blank"><img src="https://media.portal.lk/General/Public/new-twitter.png" alt="X (Twitter)"></a>
<a href="https://www.tiktok.com/@portaldotlk" target="_blank"><img src="https://media.portal.lk/General/Public/tiktok.png" alt="TikTok"></a>
<a href="https://www.youtube.com/@Portaldotlk" target="_blank"><img src="https://media.portal.lk/General/Public/youtube.png" alt="YouTube"></a>
<a href="https://www.linkedin.com/company/portaldotlk/" target="_blank"><img src="https://media.portal.lk/General/Public/linkedin-01.png" alt="LinkedIn"></a>
</div>
<div class="legal-links"><a href="#">Marketplace Agreement</a><a href="#">Privacy Policy</a></div>
<div class="legal-links"><a href="#">Terms & Conditions</a><a href="#">Return & Refund Policy</a></div>
<div class="legal-links"><a href="#">Warranty policy</a></div>
</div>
<div class="copyright">Copyright © 2026 Portal. All Rights Reserved</div>
</div></div>
</body></html>`;
  }

/**
   * Fetch order data with items for email template building.
   */
  private async fetchOrderForEmail(orderId: string) {
    const order = await this.prisma.order.findFirst({
      where: { OR: [{ id: orderId }, { orderId: orderId }] },
      select: {
        orderId: true,
        subtotal: true,
        shippingFee: true,
        total: true,
        items: {
          select: {
            id: true,
            productName: true,
            variantName: true,
            variantOptions: true,
            imageUrl: true,
            quantity: true,
            unitPrice: true,
            subtotal: true,
            status: true,
            cancelledBy: true,
            cancellationNote: true,
          },
        },
      },
    });
    return order;
  }

  /**
   * Build HTML for the items list with optional status badges.
   */
  private buildItemsHtml(
    items: Array<{
      productName: string;
      variantName: string | null;
      variantOptions: Array<{ levelName: string; value: string }> | null;
      imageUrl: string | null;
      quantity: number;
      unitPrice: number;
      subtotal: number;
      status?: string;
    }>,
    showStatus = false,
  ): string {
    let html = '<div class="section"><p class="section-title">Order Items</p>';
    for (const item of items) {
      const imgSrc =
        item.imageUrl || 'https://media.portal.lk/General/Public/placeholder.png';
      const variantStr =
        item.variantName && item.variantOptions
          ? item.variantOptions
              .map((o) => `${o.levelName}: ${o.value}`)
              .join(', ')
          : item.variantName || '';

      let statusBadge = '';
      if (showStatus && item.status) {
        let badgeClass = 'badge';
        if (item.status === 'ACCEPTED') badgeClass = 'badge badge-accepted';
        else if (item.status === 'REJECTED') badgeClass = 'badge badge-rejected';
        else if (item.status === 'CANCELLED') badgeClass = 'badge badge-cancelled';
        statusBadge = `<span class="${badgeClass}" style="float:right">${item.status}</span>`;
      }

      html += `
        <div class="order-item">
          <img src="${imgSrc}" alt="${item.productName}" class="item-image" style="background:#f5f5f5">
          <div class="item-details">
            <p class="item-name">${item.productName}${statusBadge}</p>
            ${variantStr ? `<p class="item-variant"><span class="item-variant-label">${variantStr}</span></p>` : ''}
            <p class="item-qty">Qty: ${item.quantity}</p>
            <p class="item-price">LKR ${Number(item.subtotal).toLocaleString()}</p>
          </div>
        </div>`;
    }
    html += '</div>';
    return html;
  }

  /**
   * Build HTML for the order summary (subtotal, shipping, total).
   */
  private buildSummaryHtml(
    subtotal: number,
    shippingFee: number,
    total: number,
  ): string {
    return `
      <div class="divider"></div>
      <div class="section">
        <p class="section-title">Order Summary</p>
        <div class="summary-row">
          <span class="summary-label">Subtotal</span>
          <span class="summary-value">LKR ${subtotal.toLocaleString()}</span>
        </div>
        <div class="summary-row">
          <span class="summary-label">Shipping Fee</span>
          <span class="summary-value">LKR ${shippingFee.toLocaleString()}</span>
        </div>
        <div class="summary-total">
          <span class="summary-total-label">Total</span>
          <span class="summary-total-value">LKR ${total.toLocaleString()}</span>
        </div>
      </div>`;
  }
  async sendNewOrderEmail(
    sellerId: string,
    orderId: string,
    items: Array<{
      productName: string;
      variantName: string | null;
      variantOptions: Array<{ levelName: string; value: string }> | null;
      imageUrl: string | null;
      quantity: number;
      unitPrice: number;
      subtotal: number;
    }>,
    orderData: {
      orderId: string;
      createdAt: Date;
      subtotal: number;
      shippingFee: number;
      total: number;
    },
  ): Promise<boolean> {
    try {
      if (
        !process.env.ZEPTOMAIL_SMTP_USER ||
        !process.env.ZEPTOMAIL_SMTP_PASS
      ) {
        this.logger.log(
          `[DEV MODE] Seller New Order Email would be sent for order ${orderId} to seller ${sellerId}`,
        );
        return true;
      }

      const seller = await this.prisma.sellerAccount.findUnique({
        where: { id: sellerId },
        select: { email: true, store: { select: { storeName: true } } },
      });

      if (!seller?.email) {
        this.logger.warn(
          `Cannot send seller new order email: seller email not found for seller ${sellerId}`,
        );
        return true;
      }

      const sellerEmail = seller.email;
      const sellerName = seller.store?.storeName || 'Seller';

      const formattedDate = new Date(orderData.createdAt).toLocaleDateString(
        'en-US',
        {
          year: 'numeric',
          month: 'long',
          day: 'numeric',
        },
      );
      const formattedTime = new Date(orderData.createdAt).toLocaleTimeString(
        'en-US',
        {
          hour: 'numeric',
          minute: '2-digit',
        },
      );

      const html = this.buildNewOrderEmailTemplate({
        sellerName,
        orderId: orderData.orderId,
        formattedDate,
        formattedTime,
        items,
        subtotal: orderData.subtotal,
        shippingFee: orderData.shippingFee,
        total: orderData.total,
      });

      const mailOptions = {
        from: process.env.MAIL_FROM || 'Portal <noreply@portal.lk>',
        to: sellerEmail,
        subject: `You've received a new order #${orderData.orderId}`,
        html,
        text: `Hi ${sellerName}, you've received a new order #${orderData.orderId}, placed on ${formattedDate} at ${formattedTime}. Please review and accept this order within 24 hours. If the order is not accepted within this time, it will expire automatically. Once accepted, please begin preparing the order for shipment.`,
      };

      this.logger.log(
        `Sending seller new order email to ${sellerEmail} for order ${orderId}`,
      );
      const info = (await this.transporter.sendMail(mailOptions)) as {
        accepted?: unknown[];
      };
      const accepted = Boolean(info.accepted?.length);
      if (accepted) {
        this.logger.log(
          `Seller new order email sent successfully to ${sellerEmail}`,
        );
      }
      return accepted;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(
        `Failed to send seller new order email for ${orderId}:`,
        message,
      );
      return false;
    }
  }

  /**
   * Get professional HTML email template for a seller's new-order notification.
   * Mirrors the OTP / order-placed templates' header, spacing, typography,
   * section structure, and dark-mode handling (CSS-class based, no
   * Figma-export inline styles or CSS variables).
   */
  private buildNewOrderEmailTemplate(params: {
    sellerName: string;
    orderId: string;
    formattedDate: string;
    formattedTime: string;
    items: Array<{
      productName: string;
      variantName: string | null;
      variantOptions: Array<{ levelName: string; value: string }> | null;
      imageUrl: string | null;
      quantity: number;
      unitPrice: number;
      subtotal: number;
    }>;
    subtotal: number;
    shippingFee: number;
    total: number;
  }): string {
    const formatLkr = (value: number) =>
      'Rs. ' +
      value.toLocaleString('en-LK', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });

    const totalItems = params.items.reduce((s, i) => s + i.quantity, 0);

    const itemsHtml = params.items
      .map((item, idx, arr) => {
        const variantHtml =
          item.variantOptions && item.variantOptions.length > 0
            ? item.variantOptions
                .map(
                  (opt) =>
                    `<p class="item-variant"><span class="item-variant-label">${opt.levelName}:</span> ${opt.value}</p>`,
                )
                .join('')
            : item.variantName
              ? `<p class="item-variant">${item.variantName}</p>`
              : '';

        const image = item.imageUrl
          ? `<img src="${item.imageUrl}" alt="${item.productName}" class="item-image">`
          : `<div class="item-image item-image-placeholder"></div>`;

        return `
                <div class="order-item${idx < arr.length - 1 ? ' order-item-spaced' : ''}">
                    ${image}
                    <div class="item-details">
                        <p class="item-name">${item.productName}</p>
                        ${variantHtml}
                        <p class="item-price">${formatLkr(item.unitPrice)}</p>
                        <p class="item-qty">Qty: ${item.quantity}</p>
                    </div>
                </div>`;
      })
      .join('');

    const orderSummaryItemsHtml = params.items
      .map(
        (item) => `
                    <div class="summary-row">
                        <span class="summary-label">${item.productName} &times;${item.quantity}</span>
                        <span class="summary-value">${formatLkr(item.subtotal)}</span>
                    </div>`,
      )
      .join('');

    return `
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="initial-scale=1, width=device-width">
    <meta name="color-scheme" content="light dark">
    <meta name="supported-color-schemes" content="light dark">
    <style>
        :root {
            color-scheme: light dark;
            supported-color-schemes: light dark;
        }
        body {
            margin: 0;
            padding: 0;
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
            background-color: transparent !important;
        }
        .email-wrapper {
            background-color: transparent !important;
            padding: 0;
        }
        .email-template {
            width: 100%;
            max-width: 600px;
            margin: 0 auto;
            background-color: transparent !important;
            padding: 0;
            border-radius: 12px;
            border: 0.5px solid #e2e8f0;
            box-shadow: 0px 1px 2px rgba(0, 0, 0, 0.05);
            overflow: hidden;
        }
        .header {
            background-color: #6b53ff;
            padding: 16px;
            text-align: center;
            border-radius: 12px 12px 0 0;
        }
        .header img {
            max-width: 160px;
        }
        .content-wrapper {
            padding: 24px 24px 0px 24px;
        }
        .title {
            margin: 0 0 24px 0;
            font-size: 30px;
            letter-spacing: -0.01em;
            line-height: 105%;
            color: #0b121f;
            font-weight: bold;
        }
        .text {
            margin: 0 0 16px 0;
            font-size: 18px;
            letter-spacing: 0.01em;
            line-height: 135%;
            color: #4b5563;
        }
        .text strong {
            color: #0b121f;
        }
        .btn-container {
            margin: 0 0 36px 0;
        }
        .btn {
            display: inline-block;
            background-color: #6b53ff;
            color: #ffffff !important;
            text-decoration: none;
            font-size: 16px;
            font-weight: 600;
            padding: 12px 28px;
            border-radius: 8px;
        }
        .link {
            color: #6b53ff;
            text-decoration: none;
        }
        .divider {
            height: 1px;
            background-color: #e2e8f0;
            margin: 0 0 28px 0;
        }
        .section {
            margin: 0 0 28px 0;
        }
        .section-title-row {
            margin: 0 0 12px 0;
        }
        .section-title {
            font-size: 18px;
            font-weight: 600;
            color: #0b121f;
            letter-spacing: 0.01em;
        }
        .badge {
            display: inline-block;
            margin-left: 8px;
            background-color: #f5f5f5;
            border-radius: 999px;
            padding: 4px 12px;
            font-size: 13px;
            font-weight: 500;
            color: #0b121f;
        }
        .badge-float {
            float: right;
        }
        .info-line {
            margin: 0 0 6px 0;
            font-size: 16px;
            color: #4b5563;
            line-height: 135%;
        }
        .info-line:last-child {
            margin-bottom: 0;
        }
        .order-item {
            display: table;
            width: 100%;
        }
        .order-item-spaced {
            margin-bottom: 16px;
            padding-bottom: 16px;
            border-bottom: 1px solid #e2e8f0;
        }
        .item-image {
            display: table-cell;
            width: 72px;
            min-width: 72px;
            height: 72px;
            border-radius: 8px;
            object-fit: cover;
            vertical-align: top;
        }
        .item-image-placeholder {
            background-color: #f5f5f5;
        }
        .item-details {
            display: table-cell;
            vertical-align: top;
            padding-left: 16px;
        }
        .item-name {
            margin: 0 0 6px 0;
            font-size: 16px;
            font-weight: 600;
            color: #0b121f;
            line-height: 135%;
        }
        .item-variant {
            margin: 0 0 2px 0;
            font-size: 14px;
            color: #6b7280;
            line-height: 135%;
        }
        .item-variant-label {
            color: #4b5563;
            font-weight: 500;
        }
        .item-price {
            margin: 8px 0 0 0;
            font-size: 16px;
            font-weight: 600;
            color: #6b53ff;
        }
        .item-qty {
            margin: 2px 0 0 0;
            font-size: 14px;
            color: #6b7280;
        }
        .summary-row {
            display: table;
            width: 100%;
            margin: 0 0 12px 0;
            font-size: 16px;
            color: #0b121f;
        }
        .summary-row:last-child {
            margin-bottom: 0;
        }
        .summary-label {
            display: table-cell;
            text-align: left;
            padding-right: 12px;
        }
        .summary-value {
            display: table-cell;
            text-align: right;
            white-space: nowrap;
        }
        .summary-total {
            display: table;
            width: 100%;
            padding-top: 12px;
            margin-top: 4px;
            border-top: 1px solid #e2e8f0;
        }
        .summary-total-label {
            display: table-cell;
            text-align: left;
            font-size: 18px;
            font-weight: 600;
            color: #0b121f;
        }
        .summary-total-value {
            display: table-cell;
            text-align: right;
            font-size: 22px;
            font-weight: bold;
            color: #0b121f;
        }
        .help-row {
            display: table;
            width: 100%;
        }
        .help-text {
            display: table-cell;
            vertical-align: middle;
        }
        .help-btn-cell {
            display: table-cell;
            vertical-align: middle;
            text-align: right;
            white-space: nowrap;
            width: 1%;
        }
        .btn-outline {
            display: inline-block;
            border: 1px solid #6b53ff;
            color: #6b53ff !important;
            text-decoration: none;
            font-size: 15px;
            font-weight: 600;
            padding: 10px 22px;
            border-radius: 8px;
            margin-left: 16px;
        }
        .signature {
            margin-top: 4px;
        }
        .signature-text {
            margin: 0 0 6px 0;
            font-size: 18px;
            letter-spacing: 0.02em;
            line-height: 130%;
            color: #4b5563;
        }
        .signature-name {
            margin: 0;
            font-size: 18px;
            letter-spacing: 0.02em;
            line-height: 130%;
            color: #0b121f;
            font-weight: 500;
        }
        .footer {
            text-align: center;
            padding: 16px 24px 24px 24px;
            margin-top: 0;
        }
        .app-title {
            font-size: 14px;
            font-weight: 400;
            color: #0b121f;
            margin-bottom: 16px;
        }
        .app-links {
            text-align: center;
            margin: 20px 0;
            white-space: nowrap;
        }
        .app-links a {
            display: inline-block;
            text-decoration: none;
            margin: 0 8px;
        }
        .app-links img {
            max-height: 40px;
            width: auto;
            max-width: 42vw;
            vertical-align: middle;
        }
        .footer-title {
            margin: 24px 0 16px 0;
            font-size: 14px;
            font-weight: 600;
            letter-spacing: 0.02em;
            line-height: 130%;
            text-transform: capitalize;
            color: #0b121f;
        }
        .social-links {
            text-align: center;
            margin: 20px 0;
        }
        .social-links a {
            text-decoration: none;
            margin: 0 5px;
            display: inline-block;
        }
        .social-links img {
            width: 24px;
            height: 24px;
            vertical-align: middle;
            transition: opacity 0.2s;
        }
        .social-links img:hover {
            opacity: 0.7;
        }
        .legal-links {
            margin: 0 0 8px 0;
        }
        .legal-links a {
            color: #4b5563;
            text-decoration: none;
            font-size: 12px;
            padding: 0 8px;
        }
        .copyright {
            margin: 0;
            font-size: 14px;
            letter-spacing: 0.02em;
            line-height: 130%;
            text-transform: capitalize;
            color: #4b5563;
            background-color: #f5f5f5;
            width: 100%;
            padding: 10px 0;
            text-align: center;
            border-top: 1px solid #e2e8f0;
        }

        /* Dark mode styles */
        @media (prefers-color-scheme: dark) {
            .email-template {
                border-color: #3a3a3c !important;
            }
            .title {
                color: #ffffff !important;
            }
            .text {
                color: #b4b4b8 !important;
            }
            .text strong {
                color: #ffffff !important;
            }
            .link {
                color: #8b7cff !important;
            }
            .divider {
                background-color: #3a3a3c !important;
            }
            .section-title {
                color: #ffffff !important;
            }
            .badge {
                background-color: #2c2c2e !important;
                color: #ffffff !important;
            }
            .info-line {
                color: #b4b4b8 !important;
            }
            .order-item-spaced {
                border-bottom-color: #3a3a3c !important;
            }
            .item-image-placeholder {
                background-color: #2c2c2e !important;
            }
            .item-name {
                color: #ffffff !important;
            }
            .item-variant {
                color: #9a9aa0 !important;
            }
            .item-variant-label {
                color: #b4b4b8 !important;
            }
            .item-price {
                color: #8b7cff !important;
            }
            .item-qty {
                color: #9a9aa0 !important;
            }
            .summary-row {
                color: #ffffff !important;
            }
            .summary-total {
                border-top-color: #3a3a3c !important;
            }
            .summary-total-label,
            .summary-total-value {
                color: #ffffff !important;
            }
            .btn-outline {
                color: #8b7cff !important;
                border-color: #8b7cff !important;
            }
            .signature-text {
                color: #b4b4b8 !important;
            }
            .signature-name {
                color: #ffffff !important;
            }
            .app-title {
                color: #ffffff !important;
            }
            .footer-title {
                color: #ffffff !important;
            }
            .legal-links a {
                color: #b4b4b8 !important;
            }
            .copyright {
                color: #b4b4b8 !important;
                background-color: #2c2c2e !important;
                border-top-color: #3a3a3c !important;
            }
        }
    </style>
</head>
<body>
    <div class="email-wrapper">
        <div class="email-template">
            <!-- Header -->
            <div class="header">
                <img src="https://media.portal.lk/General/Public/Portal%20Logo%20White%20PNG.png" alt="Portal Logo" style="filter: none; max-width: 160px;">
            </div>

            <!-- Content -->
            <div class="content-wrapper">
                <h1 class="title">You've received a new order</h1>

                <p class="text">Hi ${params.sellerName},</p>
                <p class="text">You've received a new order <strong>#${params.orderId}</strong>, placed on <strong>${params.formattedDate} at ${params.formattedTime}</strong>.</p>
                <p class="text">Please review and accept this order within <strong>24 hours</strong>. If the order is not accepted within this time, it will expire automatically.</p>
                <p class="text">Once accepted, please begin preparing the order for shipment.</p>

                <div class="btn-container">
                    <a href="https://portal.lk" class="btn">View Order</a>
                </div>

                <div class="divider"></div>

                <!-- Products -->
                <div class="section">
                    <div class="section-title-row">
                        <span class="section-title">Products</span>
                    </div>
                    ${itemsHtml}
                </div>

                <div class="divider"></div>

                <!-- Order Summary -->
                <div class="section">
                    <div class="section-title-row">
                        <span class="section-title">Order Summary</span>
                        <span class="badge badge-float">${totalItems} Items</span>
                    </div>
                    <div style="clear: both;"></div>
                    ${orderSummaryItemsHtml}
                    <div class="summary-total">
                        <span class="summary-total-label">Total</span>
                        <span class="summary-total-value">${formatLkr(params.total)}</span>
                    </div>
                </div>

                <div class="divider"></div>

                <!-- Help -->
                <div class="section">
                    <div class="help-row">
                        <div class="help-text">
                            <p class="info-line" style="font-size: 16px; font-weight: 600; color: #0b121f; margin-bottom: 4px;">Need Help with Your Order?</p>
                            <p class="info-line">If you have any questions about your order, our customer care team is here to help you.</p>
                        </div>
                        <div class="help-btn-cell">
                            <a href="mailto:help@portal.lk" class="btn-outline">Contact Us</a>
                        </div>
                    </div>
                </div>

                <div class="signature">
                    <p class="signature-text">Thank you,</p>
                    <p class="signature-name">Team Portal</p>
                </div>
            </div>

            <!-- Footer -->
            <div class="footer">
                <div class="divider"></div>

                <p class="app-title">Step Into Portal, Download the App</p>
                <div class="app-links">
                    <a href="https://www.facebook.com/Portaldotlk" target="_blank">
                        <img src="https://media.portal.lk/General/Public/App%20Store.png" alt="App Store">
                    </a>
                    <a href="https://play.google.com/store/apps/details?id=lk.portal.app" target="_blank">
                        <img src="https://media.portal.lk/General/Public/Play%20Store.png" alt="Play Store">
                    </a>
                </div>

                <p class="footer-title">Follow Portal's Journey</p>
                <div class="social-links">
                    <a href="https://www.facebook.com/Portaldotlk" target="_blank">
                        <img src="https://media.portal.lk/General/Public/facebook-02.png" alt="Facebook">
                    </a>
                    <a href="https://www.instagram.com/portaldotlk/" target="_blank">
                        <img src="https://media.portal.lk/General/Public/instagram.png" alt="Instagram">
                    </a>
                    <a href="https://x.com/Portaldotlk" target="_blank">
                        <img src="https://media.portal.lk/General/Public/new-twitter.png" alt="X (Twitter)">
                    </a>
                    <a href="https://www.tiktok.com/@portaldotlk" target="_blank">
                        <img src="https://media.portal.lk/General/Public/tiktok.png" alt="TikTok">
                    </a>
                    <a href="https://www.youtube.com/@Portaldotlk" target="_blank">
                        <img src="https://media.portal.lk/General/Public/youtube.png" alt="YouTube">
                    </a>
                    <a href="https://www.linkedin.com/company/portaldotlk/" target="_blank">
                        <img src="https://media.portal.lk/General/Public/linkedin-01.png" alt="LinkedIn">
                    </a>
                </div>

                <div class="legal-links">
                    <a href="#">Marketplace Agreement</a>
                    <a href="#">Privacy Policy</a>
                </div>
                <div class="legal-links">
                    <a href="#">Terms & Conditions</a>
                    <a href="#">Return & Refund Policy</a>
                </div>
                <div class="legal-links">
                    <a href="#">Warranty policy</a>
                </div>
            </div>

            <div class="copyright">Copyright © 2026 Portal. All Rights Reserved</div>
        </div>
    </div>
</body>
</html>
    `;
  }

  // ──────────────────────────────────────────────
  // Public notification methods
  // ──────────────────────────────────────────────

  // #2 — Seller accepted the order
  async sendOrderAcceptedToSellerEmail(orderId: string): Promise<void> {
    try {
      if (!process.env.ZEPTOMAIL_SMTP_USER || !process.env.ZEPTOMAIL_SMTP_PASS) {
        this.logger.log(`[DEV MODE] Seller accepted email for order ${orderId}`);
        return;
      }
      const seller = await this.getSellerFromOrder(orderId);
      if (!seller) return;
      const order = await this.fetchOrderForEmail(orderId);
      if (!order) return;

      const items = order.items.map((i: any) => ({
        productName: i.productName, variantName: i.variantName, variantOptions: i.variantOptions as any,
        imageUrl: i.imageUrl, quantity: i.quantity, unitPrice: Number(i.unitPrice), subtotal: Number(i.subtotal),
      }));

      const body = `        <p class="text">You've accepted order <strong>#${orderId}</strong>.</p>
        <p class="text">Please ensure the order is shipped within <strong>2 dispatch days</strong> from acceptance. This helps ensure timely delivery to the buyer.</p>
        <p class="text">We'll keep you updated as the order progresses.</p>
        ${this.buildItemsHtml(items)}
        ${this.buildSummaryHtml(Number(order.subtotal), Number(order.shippingFee), Number(order.total))}`;

      const html = this.buildBaseHtml("You've Accepted The Order", seller.storeName, body);
      const mailOptions = { from: process.env.MAIL_FROM || 'Portal <noreply@portal.lk>', to: seller.email, subject: `You've Accepted The Order #${orderId}`, html };
      const info = await this.transporter.sendMail(mailOptions);
      if (info.accepted?.length) this.logger.log(`Seller accepted email sent to ${seller.email} for order ${orderId}`);
    } catch (error) {
      this.logger.error(`Failed to send seller accepted email for order ${orderId}: ${error.message}`);
    }
  }

  // #3 — Order expired (not accepted within 24h)
  async sendOrderExpiredToSellerEmail(orderId: string): Promise<void> {
    try {
      if (!process.env.ZEPTOMAIL_SMTP_USER || !process.env.ZEPTOMAIL_SMTP_PASS) {
        this.logger.log(`[DEV MODE] Seller expired (pending) email for order ${orderId}`);
        return;
      }
      const seller = await this.getSellerFromOrder(orderId);
      if (!seller) return;

      const body = `<div class="section"><p class="text">Order <strong>#${orderId}</strong> has expired because it was not accepted within <strong>24 hours</strong> of being placed.</p>
        <p class="text">The order will not be processed further.</p>
        <p class="text">Please ensure future orders are accepted within 24 hours to avoid expiration.</p></div>`;
      const html = this.buildBaseHtml('Your Order Has Expired', seller.storeName, body);
      const mailOptions = { from: process.env.MAIL_FROM || 'Portal <noreply@portal.lk>', to: seller.email, subject: `Your Order Has Expired #${orderId}`, html };
      const info = await this.transporter.sendMail(mailOptions);
      if (info.accepted?.length) this.logger.log(`Seller expiry email sent to ${seller.email} for order ${orderId}`);
    } catch (error) {
      this.logger.error(`Failed to send seller expiry email for order ${orderId}: ${error.message}`);
    }
  }

  // #4 — Order expired (not shipped within dispatch days)
  async sendOrderExpiredForProcessingToSellerEmail(orderId: string): Promise<void> {
    try {
      if (!process.env.ZEPTOMAIL_SMTP_USER || !process.env.ZEPTOMAIL_SMTP_PASS) {
        this.logger.log(`[DEV MODE] Seller expired (processing) email for order ${orderId}`);
        return;
      }
      const seller = await this.getSellerFromOrder(orderId);
      if (!seller) return;

      const body = `<div class="section"><p class="text">Order <strong>#${orderId}</strong> has expired because it was not shipped within <strong>2 dispatch days</strong> after acceptance.</p>
        <p class="text">The order will not be processed further.</p>
        <p class="text">Please ensure future orders are shipped within 2 dispatch days after acceptance to avoid expiration.</p></div>`;
      const html = this.buildBaseHtml('Your Order Has Expired', seller.storeName, body);
      const mailOptions = { from: process.env.MAIL_FROM || 'Portal <noreply@portal.lk>', to: seller.email, subject: `Your Order Has Expired #${orderId}`, html };
      const info = await this.transporter.sendMail(mailOptions);
      if (info.accepted?.length) this.logger.log(`Seller expiry (processing) email sent to ${seller.email} for order ${orderId}`);
    } catch (error) {
      this.logger.error(`Failed to send seller expiry (processing) email for order ${orderId}: ${error.message}`);
    }
  }

  // #5 — Buyer cancelled entire order
  async sendOrderCancelledToSellerEmail(orderId: string): Promise<void> {
    try {
      if (!process.env.ZEPTOMAIL_SMTP_USER || !process.env.ZEPTOMAIL_SMTP_PASS) {
        this.logger.log(`[DEV MODE] Seller cancelled email for order ${orderId}`);
        return;
      }
      const seller = await this.getSellerFromOrder(orderId);
      if (!seller) return;
      const order = await this.fetchOrderForEmail(orderId);
      if (!order) return;

      const items = order.items.map((i: any) => ({
        productName: i.productName, variantName: i.variantName, variantOptions: i.variantOptions as any,
        imageUrl: i.imageUrl, quantity: i.quantity, unitPrice: Number(i.unitPrice), subtotal: Number(i.subtotal),
        status: i.status as string,
      }));

      const body = `        <p class="text">The buyer has cancelled order <strong>#${orderId}</strong>.</p>
        <p class="text">The order will not be processed further, and you do not need to prepare or ship it.</p>
        ${this.buildItemsHtml(items, true)}
        ${this.buildSummaryHtml(Number(order.subtotal), Number(order.shippingFee), Number(order.total))}`;
      const html = this.buildBaseHtml('The Buyer Has Cancelled The Order', seller.storeName, body);
      const mailOptions = { from: process.env.MAIL_FROM || 'Portal <noreply@portal.lk>', to: seller.email, subject: `The Buyer Has Cancelled The Order #${orderId}`, html };
      const info = await this.transporter.sendMail(mailOptions);
      if (info.accepted?.length) this.logger.log(`Seller cancelled email sent to ${seller.email} for order ${orderId}`);
    } catch (error) {
      this.logger.error(`Failed to send seller cancelled email for order ${orderId}: ${error.message}`);
    }
  }

  // #6 — Buyer cancelled some items
  async sendOrderPartiallyCancelledToSellerEmail(orderId: string): Promise<void> {
    try {
      if (!process.env.ZEPTOMAIL_SMTP_USER || !process.env.ZEPTOMAIL_SMTP_PASS) {
        this.logger.log(`[DEV MODE] Seller partially cancelled email for order ${orderId}`);
        return;
      }
      const seller = await this.getSellerFromOrder(orderId);
      if (!seller) return;
      const order = await this.fetchOrderForEmail(orderId);
      if (!order) return;

      const items = order.items.map((i: any) => ({
        productName: i.productName, variantName: i.variantName, variantOptions: i.variantOptions as any,
        imageUrl: i.imageUrl, quantity: i.quantity, unitPrice: Number(i.unitPrice), subtotal: Number(i.subtotal),
        status: i.status as string,
      }));

      const body = `        <p class="text">The buyer has cancelled some items in order <strong>#${orderId}</strong>.</p>
        <p class="text">Please do not prepare or ship the cancelled items. Any remaining items in the order will continue to be processed as usual.</p>
        ${this.buildItemsHtml(items, true)}
        ${this.buildSummaryHtml(Number(order.subtotal), Number(order.shippingFee), Number(order.total))}`;
      const html = this.buildBaseHtml('Some Items In The Order Have Been Cancelled', seller.storeName, body);
      const mailOptions = { from: process.env.MAIL_FROM || 'Portal <noreply@portal.lk>', to: seller.email, subject: `Some Items In The Order Have Been Cancelled #${orderId}`, html };
      const info = await this.transporter.sendMail(mailOptions);
      if (info.accepted?.length) this.logger.log(`Seller partially cancelled email sent to ${seller.email} for order ${orderId}`);
    } catch (error) {
      this.logger.error(`Failed to send seller partially cancelled email for order ${orderId}: ${error.message}`);
    }
  }

  // #7 — Seller rejected entire order
  async sendOrderRejectedToSellerEmail(orderId: string): Promise<void> {
    try {
      if (!process.env.ZEPTOMAIL_SMTP_USER || !process.env.ZEPTOMAIL_SMTP_PASS) {
        this.logger.log(`[DEV MODE] Seller rejected email for order ${orderId}`);
        return;
      }
      const seller = await this.getSellerFromOrder(orderId);
      if (!seller) return;
      const order = await this.fetchOrderForEmail(orderId);
      if (!order) return;

      const items = order.items.map((i: any) => ({
        productName: i.productName, variantName: i.variantName, variantOptions: i.variantOptions as any,
        imageUrl: i.imageUrl, quantity: i.quantity, unitPrice: Number(i.unitPrice), subtotal: Number(i.subtotal),
        status: i.status as string,
      }));

      const body = `        <p class="text">You've rejected order <strong>#${orderId}</strong>.</p>
        <p class="text">The order will not be processed further.</p>
        <p class="text">Thank you for keeping your orders and product availability up to date on Portal.</p>
        ${this.buildItemsHtml(items, true)}
        ${this.buildSummaryHtml(Number(order.subtotal), Number(order.shippingFee), Number(order.total))}`;
      const html = this.buildBaseHtml("You've Rejected The Order", seller.storeName, body);
      const mailOptions = { from: process.env.MAIL_FROM || 'Portal <noreply@portal.lk>', to: seller.email, subject: `You've Rejected The Order #${orderId}`, html };
      const info = await this.transporter.sendMail(mailOptions);
      if (info.accepted?.length) this.logger.log(`Seller rejected email sent to ${seller.email} for order ${orderId}`);
    } catch (error) {
      this.logger.error(`Failed to send seller rejected email for order ${orderId}: ${error.message}`);
    }
  }

  // #8 — Seller rejected some items (during PROCESSING via rejectItem)
  async sendOrderPartiallyRejectedToSellerEmail(orderId: string): Promise<void> {
    try {
      if (!process.env.ZEPTOMAIL_SMTP_USER || !process.env.ZEPTOMAIL_SMTP_PASS) {
        this.logger.log(`[DEV MODE] Seller partially rejected email for order ${orderId}`);
        return;
      }
      const seller = await this.getSellerFromOrder(orderId);
      if (!seller) return;
      const order = await this.fetchOrderForEmail(orderId);
      if (!order) return;

      const items = order.items.map((i: any) => ({
        productName: i.productName, variantName: i.variantName, variantOptions: i.variantOptions as any,
        imageUrl: i.imageUrl, quantity: i.quantity, unitPrice: Number(i.unitPrice), subtotal: Number(i.subtotal),
        status: i.status as string,
      }));

      const body = `        <p class="text">You've rejected some items in order <strong>#${orderId}</strong>.</p>
        <p class="text">Those items will not be processed further.</p>
        <p class="text">Any remaining items in the order will continue to be processed as usual. Please prepare the remaining items within the required time.</p>
        ${this.buildItemsHtml(items, true)}
        ${this.buildSummaryHtml(Number(order.subtotal), Number(order.shippingFee), Number(order.total))}`;
      const html = this.buildBaseHtml("You've Rejected Some Items In The Order", seller.storeName, body);
      const mailOptions = { from: process.env.MAIL_FROM || 'Portal <noreply@portal.lk>', to: seller.email, subject: `You've Rejected Some Items In The Order #${orderId}`, html };
      const info = await this.transporter.sendMail(mailOptions);
      if (info.accepted?.length) this.logger.log(`Seller partially rejected email sent to ${seller.email} for order ${orderId}`);
    } catch (error) {
      this.logger.error(`Failed to send seller partially rejected email for order ${orderId}: ${error.message}`);
    }
  }

  // #9 — Some accepted, others cancelled/rejected (mixed with pre-existing cancellations)
  async sendOrderPartiallyAcceptedWithCancellationsToSellerEmail(orderId: string): Promise<void> {
    try {
      if (!process.env.ZEPTOMAIL_SMTP_USER || !process.env.ZEPTOMAIL_SMTP_PASS) {
        this.logger.log(`[DEV MODE] Seller mixed accepted/cancelled/rejected email for order ${orderId}`);
        return;
      }
      const seller = await this.getSellerFromOrder(orderId);
      if (!seller) return;
      const order = await this.fetchOrderForEmail(orderId);
      if (!order) return;

      const items = order.items.map((i: any) => ({
        productName: i.productName, variantName: i.variantName, variantOptions: i.variantOptions as any,
        imageUrl: i.imageUrl, quantity: i.quantity, unitPrice: Number(i.unitPrice), subtotal: Number(i.subtotal),
        status: i.status as string,
      }));

      const body = `        <p class="text">There have been some changes to order <strong>#${orderId}</strong>.</p>
        <p class="text">Some items in the order have been accepted. Other items were either cancelled by the buyer or rejected by you.</p>
        <p class="text">The cancelled or rejected items will not be processed further.</p>
        <p class="text">Please prepare the accepted items for shipment within the required time.</p>
        ${this.buildItemsHtml(items, true)}
        ${this.buildSummaryHtml(Number(order.subtotal), Number(order.shippingFee), Number(order.total))}`;
      const html = this.buildBaseHtml('Some Items In The Order Were Accepted And Others Cancelled Or Rejected', seller.storeName, body);
      const mailOptions = { from: process.env.MAIL_FROM || 'Portal <noreply@portal.lk>', to: seller.email, subject: `Some Items In The Order Were Accepted And Others Cancelled Or Rejected #${orderId}`, html };
      const info = await this.transporter.sendMail(mailOptions);
      if (info.accepted?.length) this.logger.log(`Seller mixed email sent to ${seller.email} for order ${orderId}`);
    } catch (error) {
      this.logger.error(`Failed to send seller mixed email for order ${orderId}: ${error.message}`);
    }
  }

  // #10 — Order delivered
  async sendOrderDeliveredToSellerEmail(orderId: string): Promise<void> {
    try {
      if (!process.env.ZEPTOMAIL_SMTP_USER || !process.env.ZEPTOMAIL_SMTP_PASS) {
        this.logger.log(`[DEV MODE] Seller delivered email for order ${orderId}`);
        return;
      }
      const seller = await this.getSellerFromOrder(orderId);
      if (!seller) return;

      const body = `<div class="section"><p class="text">Good news! Order <strong>#${orderId}</strong> has been delivered successfully to the buyer.</p>
        <p class="text">No further action is required from you for this order.</p></div>`;
      const html = this.buildBaseHtml('Your Order Has Been Delivered', seller.storeName, body);
      const mailOptions = { from: process.env.MAIL_FROM || 'Portal <noreply@portal.lk>', to: seller.email, subject: `Your Order Has Been Delivered #${orderId}`, html };
      const info = await this.transporter.sendMail(mailOptions);
      if (info.accepted?.length) this.logger.log(`Seller delivered email sent to ${seller.email} for order ${orderId}`);
    } catch (error) {
      this.logger.error(`Failed to send seller delivered email for order ${orderId}: ${error.message}`);
    }
  }

  // #11 — Delivery failed
  async sendOrderDeliveryFailedToSellerEmail(orderId: string): Promise<void> {
    try {
      if (!process.env.ZEPTOMAIL_SMTP_USER || !process.env.ZEPTOMAIL_SMTP_PASS) {
        this.logger.log(`[DEV MODE] Seller delivery failed email for order ${orderId}`);
        return;
      }
      const seller = await this.getSellerFromOrder(orderId);
      if (!seller) return;

      const body = `<div class="section"><p class="text">Unfortunately, we were unable to deliver order <strong>#${orderId}</strong> to the buyer.</p>
        <p class="text">The delivery was unsuccessful, and the order has been marked as Delivery Failed.</p>
        <p class="text">We'll keep you informed if any further action is required from you.</p></div>`;
      const html = this.buildBaseHtml('Delivery Of Your Order Has Failed', seller.storeName, body);
      const mailOptions = { from: process.env.MAIL_FROM || 'Portal <noreply@portal.lk>', to: seller.email, subject: `Delivery Of Your Order Has Failed #${orderId}`, html };
      const info = await this.transporter.sendMail(mailOptions);
      if (info.accepted?.length) this.logger.log(`Seller delivery failed email sent to ${seller.email} for order ${orderId}`);
    } catch (error) {
      this.logger.error(`Failed to send seller delivery failed email for order ${orderId}: ${error.message}`);
    }
  }

  // #12 — Some accepted, others rejected (partial accept from confirm)
  async sendOrderPartiallyAcceptedToSellerEmail(orderId: string): Promise<void> {
    try {
      if (!process.env.ZEPTOMAIL_SMTP_USER || !process.env.ZEPTOMAIL_SMTP_PASS) {
        this.logger.log(`[DEV MODE] Seller partial accept email for order ${orderId}`);
        return;
      }
      const seller = await this.getSellerFromOrder(orderId);
      if (!seller) return;
      const order = await this.fetchOrderForEmail(orderId);
      if (!order) return;

      const items = order.items.map((i: any) => ({
        productName: i.productName, variantName: i.variantName, variantOptions: i.variantOptions as any,
        imageUrl: i.imageUrl, quantity: i.quantity, unitPrice: Number(i.unitPrice), subtotal: Number(i.subtotal),
        status: i.status as string,
      }));

      const body = `        <p class="text">There have been some changes to order <strong>#${orderId}</strong>.</p>
        <p class="text">Some items in the order have been accepted. Other items were rejected by you.</p>
        <p class="text">The cancelled or rejected items will not be processed further.</p>
        <p class="text">Please prepare the accepted items for shipment within the required time.</p>
        ${this.buildItemsHtml(items, true)}
        ${this.buildSummaryHtml(Number(order.subtotal), Number(order.shippingFee), Number(order.total))}`;
      const html = this.buildBaseHtml('Some Items In The Order Were Accepted And Others Rejected', seller.storeName, body);
      const mailOptions = { from: process.env.MAIL_FROM || 'Portal <noreply@portal.lk>', to: seller.email, subject: `Some Items In The Order Were Accepted And Others Rejected #${orderId}`, html };
      const info = await this.transporter.sendMail(mailOptions);
      if (info.accepted?.length) this.logger.log(`Seller partial accept email sent to ${seller.email} for order ${orderId}`);
    } catch (error) {
      this.logger.error(`Failed to send seller partial accept email for order ${orderId}: ${error.message}`);
    }
  }
}
