import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import { Transporter } from 'nodemailer';
import { OrderItemStatus } from '@prisma/client';

@Injectable()
export class OrderEmailsService {
  private readonly logger = new Logger(OrderEmailsService.name);
  private transporter: Transporter;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {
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

  async sendOrderPlacedEmail(
    email: string,
    buyerName: string,
    data: {
      purchaseId: string;
      createdAt: Date;
      deliveryMode: string;
      paymentMethod: string;
      contactNumber: string | null;
      deliveryAddress: {
        contactName: string;
        contactNumber: string;
        addressLine1: string;
        addressLine2: string | null;
        city: { name: string };
        district: { name: string };
        province: { name: string };
      } | null;
      pickupPoint: {
        name: string;
        address: string;
        phoneNumbers: string[];
      } | null;
      orders: Array<{
        orderId: string;
        subtotal: number;
        shippingFee: number;
        total: number;
        seller: {
          store: { storeName: string; logo: string | null };
        };
        items: Array<{
          productName: string;
          variantName: string | null;
          variantOptions: Array<{ levelName: string; value: string }> | null;
          imageUrl: string | null;
          quantity: number;
          unitPrice: number;
          subtotal: number;
        }>;
      }>;
    },
  ): Promise<boolean> {
    try {
      if (
        !process.env.ZEPTOMAIL_SMTP_USER ||
        !process.env.ZEPTOMAIL_SMTP_PASS
      ) {
        this.logger.log(
          `[DEV MODE] Order Placed Email would be sent to ${email}`,
        );
        return true;
      }

      const formattedDate = new Date(data.createdAt).toLocaleDateString(
        'en-US',
        {
          year: 'numeric',
          month: 'long',
          day: 'numeric',
        },
      );
      const formattedTime = new Date(data.createdAt).toLocaleTimeString(
        'en-US',
        {
          hour: 'numeric',
          minute: '2-digit',
        },
      );

      const addressType =
        data.deliveryMode === 'HOME_DELIVERY' ? 'Home' : 'Pickup Point';
      const paymentLabel =
        data.paymentMethod === 'CASH_ON_DELIVERY' ? 'Cash on delivery' : 'Card';

      let addressName = buyerName;
      let addressContact = data.contactNumber || '';
      let addressText = '';

      if (data.deliveryMode === 'HOME_DELIVERY' && data.deliveryAddress) {
        addressName = data.deliveryAddress.contactName;
        addressContact = data.deliveryAddress.contactNumber;
        const lines = [
          data.deliveryAddress.addressLine1,
          data.deliveryAddress.addressLine2,
          data.deliveryAddress.city?.name,
          data.deliveryAddress.district?.name,
          data.deliveryAddress.province?.name,
        ];
        addressText = lines.filter(Boolean).join(', ');
      } else if (data.pickupPoint) {
        addressName = data.pickupPoint.name;
        addressContact = data.pickupPoint.phoneNumbers?.[0] || '';
        addressText = [data.pickupPoint.name, data.pickupPoint.address]
          .filter(Boolean)
          .join(', ');
      }

      const normalizedOrders = data.orders.map((o) => ({
        ...o,
        items: (o.items ?? []).map((item) => {
          const variantName =
            (item as any).variantName ??
            (item as any).variant?.variantName ??
            null;
          const variantOptions =
            (item as any).variantOptions ??
            (item as any).variant?.options ??
            null;
          return {
            ...item,
            variantName,
            variantOptions,
          };
        }),
      }));

      const html = this.buildOrderEmailTemplate({
        buyerName,
        orderId: data.orders[0]?.orderId ?? data.purchaseId,
        formattedDate,
        formattedTime,
        addressType,
        addressName,
        addressText,
        contactNumber: addressContact,
        paymentLabel,
        order: normalizedOrders[0],
        title: 'Your order has been placed',
        messageParts: [
          `Hi ${buyerName},`,
          'Thank you for your order.',
          `We've received your order <strong>#${data.orders[0]?.orderId ?? data.purchaseId}</strong>, placed on ${formattedDate} at ${formattedTime}.`,
          "The seller will review your order within 24 hours. We'll notify you once it's accepted and again when it's on its way.",
          'Thank you for choosing Portal.',
        ],
        buttonText: 'Track Order',
      });

      const mailOptions = {
        from: process.env.MAIL_FROM || 'Portal <noreply@portal.lk>',
        to: email,
        subject: `Your order ${data.orders[0]?.orderId ?? ''} has been placed`,
        html,
        text: `Hi ${buyerName}, your order ${data.orders[0]?.orderId ?? ''} has been placed on ${formattedDate} at ${formattedTime}. Thank you for choosing Portal.`,
      };

      this.logger.log(`Sending order placed email to ${email}`);
      const info = await this.transporter.sendMail(mailOptions);
      return info.accepted && info.accepted.length > 0;
    } catch (error) {
      this.logger.error(
        `Failed to send order placed email to ${email}:`,
        error.message,
      );
      return false;
    }
  }

  async sendOrderAcceptedEmail(orderId: string): Promise<void> {
    try {
      if (
        !process.env.ZEPTOMAIL_SMTP_USER ||
        !process.env.ZEPTOMAIL_SMTP_PASS
      ) {
        this.logger.log(
          `[DEV MODE] Order Accepted Email would be sent for order ${orderId}`,
        );
        return;
      }

      const order = await this.prisma.order.findFirst({
        where: {
          OR: [{ id: orderId }, { orderId: orderId }, { orderNumber: orderId }],
        },
        include: {
          purchase: {
            select: {
              purchaseId: true,
              deliveryMode: true,
              paymentMethod: true,
              contactNumber: true,
              deliveryAddress: {
                select: {
                  contactName: true,
                  contactNumber: true,
                  addressLine1: true,
                  addressLine2: true,
                  city: { select: { name: true } },
                  district: { select: { name: true } },
                  province: { select: { name: true } },
                },
              },
              pickupPoint: {
                select: {
                  name: true,
                  address: true,
                  phoneNumbers: true,
                },
              },
              user: { select: { email: true, fullName: true } },
            },
          },
          seller: {
            select: {
              store: { select: { storeName: true, logo: true } },
            },
          },
          items: {
            where: { status: { not: OrderItemStatus.CANCELLED } },
          },
        },
      });

      if (!order || !order.purchase || !order.purchase.user?.email) {
        this.logger.warn(
          `Cannot send order accepted email: order or buyer email not found for ${orderId}`,
        );
        return;
      }

      const purchase = order.purchase as any;
      const buyerEmail = purchase.user.email;
      const buyerName = purchase.user.fullName || 'Valued Customer';

      const formattedDate = new Date(order.createdAt).toLocaleDateString(
        'en-US',
        {
          year: 'numeric',
          month: 'long',
          day: 'numeric',
        },
      );
      const formattedTime = new Date(order.createdAt).toLocaleTimeString(
        'en-US',
        {
          hour: 'numeric',
          minute: '2-digit',
        },
      );

      const addressType =
        purchase.deliveryMode === 'HOME_DELIVERY' ? 'Home' : 'Pickup Point';
      const paymentLabel =
        purchase.paymentMethod === 'CASH_ON_DELIVERY'
          ? 'Cash on delivery'
          : 'Card';

      let addressName = buyerName;
      let addressContact = purchase.contactNumber || '';
      let addressText = '';

      if (
        purchase.deliveryMode === 'HOME_DELIVERY' &&
        purchase.deliveryAddress
      ) {
        addressName = purchase.deliveryAddress.contactName;
        addressContact = purchase.deliveryAddress.contactNumber;
        const lines = [
          purchase.deliveryAddress.addressLine1,
          purchase.deliveryAddress.addressLine2,
          purchase.deliveryAddress.city?.name,
          purchase.deliveryAddress.district?.name,
          purchase.deliveryAddress.province?.name,
        ];
        addressText = lines.filter(Boolean).join(', ');
      } else if (purchase.pickupPoint) {
        addressName = purchase.pickupPoint.name;
        addressContact = purchase.pickupPoint.phoneNumbers?.[0] || '';
        addressText = [purchase.pickupPoint.name, purchase.pickupPoint.address]
          .filter(Boolean)
          .join(', ');
      }

      const displayItems = (order.items ?? []).map((item) => ({
        productName: item.productName,
        variantName: item.variantName,
        variantOptions:
          (item.variantOptions as Array<{
            levelName: string;
            value: string;
          }>) ?? null,
        imageUrl: item.imageUrl,
        quantity: item.quantity,
        unitPrice: Number(item.unitPrice),
        subtotal: Number(item.subtotal),
      }));

      const subtotal = displayItems.reduce(
        (s, i) => s + i.unitPrice * i.quantity,
        0,
      );
      const shippingFee = Number(order.shippingFee);
      const total = subtotal + shippingFee;

      const html = this.buildOrderEmailTemplate({
        buyerName,
        orderId: order.orderId,
        formattedDate,
        formattedTime,
        addressType,
        addressName,
        addressText,
        contactNumber: addressContact,
        paymentLabel,
        order: {
          orderId: order.orderId,
          subtotal,
          shippingFee,
          total,
          seller: order.seller,
          items: displayItems,
        },
        title: 'Your order has been accepted',
        messageParts: [
          `Hi ${buyerName},`,
          `Good news! Your order <strong>#${order.orderId}</strong> has been accepted by the seller.`,
          "The seller will now prepare your order for shipment. We'll notify you once it's on its way.",
          'Thank you for choosing Portal.',
        ],
        buttonText: 'Track Order',
      });

      const mailOptions = {
        from: process.env.MAIL_FROM || 'Portal <noreply@portal.lk>',
        to: buyerEmail,
        subject: `Your order ${order.orderId} has been accepted`,
        html,
        text: `Hi ${buyerName}, good news! Your order ${order.orderId} has been accepted by the seller. The seller will now prepare your order for shipment. Thank you for choosing Portal.`,
      };

      this.logger.log(
        `Sending order accepted email to ${buyerEmail} for order ${orderId}`,
      );
      const info = await this.transporter.sendMail(mailOptions);
      if (info.accepted && info.accepted.length > 0) {
        this.logger.log(
          `Order accepted email sent successfully to ${buyerEmail}`,
        );
      }
    } catch (error) {
      this.logger.error(
        `Failed to send order accepted email for ${orderId}:`,
        error.message,
      );
    }
  }

  private buildOrderEmailTemplate(params: {
    buyerName: string;
    orderId: string;
    formattedDate: string;
    formattedTime: string;
    addressType: string;
    addressName: string;
    addressText: string;
    contactNumber: string;
    paymentLabel: string;
    order: {
      orderId: string;
      subtotal: number;
      shippingFee: number;
      total: number;
      seller: { store: { storeName: string; logo: string | null } };
      items: Array<{
        productName: string;
        variantName: string | null;
        variantOptions: Array<{ levelName: string; value: string }> | null;
        imageUrl: string | null;
        quantity: number;
        unitPrice: number;
        subtotal: number;
      }>;
    };
    title: string;
    messageParts: string[];
    buttonText: string;
  }): string {
    const totalItems = (params.order.items ?? []).reduce(
      (s, i) => s + i.quantity,
      0,
    );

    const formatLkr = (value: number) =>
      'Rs. ' +
      value.toLocaleString('en-LK', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });

    const sellerName = params.order.seller?.store?.storeName ?? '';

    return `
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="initial-scale=1, width=device-width">
    <meta name="color-scheme" content="light dark">
    <meta name="supported-color-schemes" content="light dark">
    <style>
        :root { color-scheme: light dark; supported-color-schemes: light dark; }
        body { margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; background-color: transparent !important; }
        .email-wrapper { background-color: transparent !important; padding: 0; }
        .email-template { width: 100%; max-width: 600px; margin: 0 auto; background-color: transparent !important; padding: 0; border-radius: 12px; border: 0.5px solid #e2e8f0; box-shadow: 0px 1px 2px rgba(0,0,0,0.05); overflow: hidden; }
        .header { background-color: #6b53ff; padding: 16px; text-align: center; border-radius: 12px 12px 0 0; }
        .header img { max-width: 160px; }
        .content-wrapper { padding: 24px 24px 0px 24px; }
        .title { margin: 0 0 24px 0; font-size: 30px; letter-spacing: -0.01em; line-height: 105%; color: #0b121f; font-weight: bold; }
        .text { margin: 0 0 16px 0; font-size: 18px; letter-spacing: 0.01em; line-height: 135%; color: #4b5563; }
        .text strong { color: #0b121f; }
        .btn-container { margin: 0 0 36px 0; }
        .btn { display: inline-block; background-color: #6b53ff; color: #ffffff !important; text-decoration: none; font-size: 16px; font-weight: 600; padding: 12px 28px; border-radius: 8px; }
        .link { color: #6b53ff; text-decoration: none; }
        .divider { height: 1px; background-color: #e2e8f0; margin: 0 0 28px 0; }
        .section { margin: 0 0 28px 0; }
        .section-title-row { margin: 0 0 12px 0; }
        .section-title { font-size: 18px; font-weight: 600; color: #0b121f; letter-spacing: 0.01em; }
        .badge { display: inline-block; margin-left: 8px; background-color: #f5f5f5; border-radius: 999px; padding: 4px 12px; font-size: 13px; font-weight: 500; color: #0b121f; }
        .badge-float { float: right; }
        .info-line { margin: 0 0 6px 0; font-size: 16px; color: #4b5563; line-height: 135%; }
        .info-line:last-child { margin-bottom: 0; }
        .order-item { display: table; width: 100%; }
        .order-item-spaced { margin-bottom: 16px; padding-bottom: 16px; border-bottom: 1px solid #e2e8f0; }
        .item-image { display: table-cell; width: 72px; min-width: 72px; height: 72px; border-radius: 8px; object-fit: cover; vertical-align: top; }
        .item-image-placeholder { background-color: #f5f5f5; }
        .item-details { display: table-cell; vertical-align: top; padding-left: 16px; }
        .item-name { margin: 0 0 6px 0; font-size: 16px; font-weight: 600; color: #0b121f; line-height: 135%; }
        .item-variant { margin: 0 0 2px 0; font-size: 14px; color: #6b7280; line-height: 135%; }
        .item-variant-label { color: #4b5563; font-weight: 500; }
        .item-price { margin: 8px 0 0 0; font-size: 16px; font-weight: 600; color: #6b53ff; }
        .item-qty { margin: 2px 0 0 0; font-size: 14px; color: #6b7280; }
        .summary-row { display: table; width: 100%; margin: 0 0 12px 0; font-size: 16px; color: #0b121f; }
        .summary-row:last-child { margin-bottom: 0; }
        .summary-label { display: table-cell; text-align: left; }
        .summary-value { display: table-cell; text-align: right; }
        .summary-savings { margin: 4px 0 16px 0; font-size: 14px; font-weight: 600; color: #15803d; background-color: #f0fdf4; border-radius: 8px; padding: 10px 16px; }
        .summary-total { display: table; width: 100%; padding-top: 12px; border-top: 1px solid #e2e8f0; }
        .summary-total-label { display: table-cell; text-align: left; font-size: 18px; font-weight: 600; color: #0b121f; }
        .summary-total-value { display: table-cell; text-align: right; font-size: 22px; font-weight: bold; color: #0b121f; }
        .help-row { display: table; width: 100%; }
        .help-text { display: table-cell; vertical-align: middle; }
        .help-btn-cell { display: table-cell; vertical-align: middle; text-align: right; white-space: nowrap; width: 1%; }
        .btn-outline { display: inline-block; border: 1px solid #6b53ff; color: #6b53ff !important; text-decoration: none; font-size: 15px; font-weight: 600; padding: 10px 22px; border-radius: 8px; margin-left: 16px; }
        .signature { margin-top: 4px; }
        .signature-text { margin: 0 0 6px 0; font-size: 18px; letter-spacing: 0.02em; line-height: 130%; color: #4b5563; }
        .signature-name { margin: 0; font-size: 18px; letter-spacing: 0.02em; line-height: 130%; color: #0b121f; font-weight: 500; }
        .footer { text-align: center; padding: 16px 24px 24px 24px; margin-top: 0; }
        .app-title { font-size: 14px; font-weight: 400; color: #0b121f; margin-bottom: 16px; }
        .app-links { text-align: center; margin: 20px 0; white-space: nowrap; }
        .app-links a { display: inline-block; text-decoration: none; margin: 0 8px; }
        .app-links img { max-height: 40px; width: auto; max-width: 42vw; vertical-align: middle; }
        .footer-title { margin: 24px 0 16px 0; font-size: 14px; font-weight: 600; letter-spacing: 0.02em; line-height: 130%; text-transform: capitalize; color: #0b121f; }
        .social-links { text-align: center; margin: 20px 0; }
        .social-links a { text-decoration: none; margin: 0 5px; display: inline-block; }
        .social-links img { width: 24px; height: 24px; vertical-align: middle; transition: opacity 0.2s; }
        .social-links img:hover { opacity: 0.7; }
        .legal-links { margin: 0 0 8px 0; }
        .legal-links a { color: #4b5563; text-decoration: none; font-size: 12px; padding: 0 8px; }
        .copyright { margin: 0; font-size: 14px; letter-spacing: 0.02em; line-height: 130%; text-transform: capitalize; color: #4b5563; background-color: #f5f5f5; width: 100%; padding: 10px 0; text-align: center; border-top: 1px solid #e2e8f0; }

        @media (prefers-color-scheme: dark) {
            .email-template { border-color: #3a3a3c !important; }
            .title { color: #ffffff !important; }
            .text { color: #b4b4b8 !important; }
            .text strong { color: #ffffff !important; }
            .link { color: #8b7cff !important; }
            .divider { background-color: #3a3a3c !important; }
            .section-title { color: #ffffff !important; }
            .badge { background-color: #2c2c2e !important; color: #ffffff !important; }
            .info-line { color: #b4b4b8 !important; }
            .order-item-spaced { border-bottom-color: #3a3a3c !important; }
            .item-image-placeholder { background-color: #2c2c2e !important; }
            .item-name { color: #ffffff !important; }
            .item-variant { color: #9a9aa0 !important; }
            .item-variant-label { color: #b4b4b8 !important; }
            .item-price { color: #8b7cff !important; }
            .item-qty { color: #9a9aa0 !important; }
            .summary-row { color: #ffffff !important; }
            .summary-savings { background-color: #052e16 !important; color: #4ade80 !important; }
            .summary-total { border-top-color: #3a3a3c !important; }
            .summary-total-label, .summary-total-value { color: #ffffff !important; }
            .btn-outline { color: #8b7cff !important; border-color: #8b7cff !important; }
            .signature-text { color: #b4b4b8 !important; }
            .signature-name { color: #ffffff !important; }
            .app-title { color: #ffffff !important; }
            .footer-title { color: #ffffff !important; }
            .legal-links a { color: #b4b4b8 !important; }
            .copyright { color: #b4b4b8 !important; background-color: #2c2c2e !important; border-top-color: #3a3a3c !important; }
        }
    </style>
</head>
<body>
    <div class="email-wrapper">
        <div class="email-template">
            <div class="header">
                <img src="https://media.portal.lk/General/Public/Portal%20Logo%20White%20PNG.png" alt="Portal Logo" style="filter: none; max-width: 160px;">
            </div>

            <div class="content-wrapper">
                <h1 class="title">${params.title}</h1>

                ${params.messageParts.map((p) => `<p class="text">${p}</p>`).join('')}

                <div class="btn-container">
                    <a href="https://portal.lk" class="btn">${params.buttonText}</a>
                </div>

                <div class="divider"></div>

                <div class="section">
                    <div class="section-title-row">
                        <span class="section-title">Delivery Address</span>
                        <span class="badge">${params.addressType}</span>
                    </div>
                    <p class="info-line">${params.addressName}</p>
                    <p class="info-line">${params.contactNumber}</p>
                    <p class="info-line">${params.addressText}</p>
                </div>

                <div class="divider"></div>

                ${
                  sellerName
                    ? `
                <div class="section">
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                        <tr>
                            <td width="20" style="padding-right:8px;vertical-align:middle;">
                                <img src="https://media.portal.lk/General/Public/store-icon.png" alt="" width="20" height="20" style="display:block;" onerror="this.style.display='none'" />
                            </td>
                            <td style="font-size:14px;font-weight:bold;color:#0b121f;">${sellerName}</td>
                        </tr>
                    </table>
                </div>
                `
                    : ''
                }

                <div class="divider"></div>

                <div class="section">
                    ${params.order.items
                      .map(
                        (item, idx, arr) => `
                    <div class="order-item${idx < arr.length - 1 ? ' order-item-spaced' : ''}">
                        ${item.imageUrl ? `<img src="${item.imageUrl}" alt="${item.productName}" class="item-image">` : `<div class="item-image item-image-placeholder"></div>`}
                        <div class="item-details">
                            <p class="item-name">${item.productName}</p>
                            ${item.variantOptions && item.variantOptions.length > 0 ? item.variantOptions.map((opt) => `<p class="item-variant"><span class="item-variant-label">${opt.levelName}:</span> ${opt.value}</p>`).join('') : item.variantName ? `<p class="item-variant">${item.variantName}</p>` : ''}
                            <p class="item-price">${formatLkr(item.unitPrice)}</p>
                            <p class="item-qty">Qty: ${item.quantity}</p>
                        </div>
                    </div>
                    `,
                      )
                      .join('')}
                </div>

                <div class="divider"></div>

                <div class="section">
                    <div class="section-title-row">
                        <span class="section-title">Order Summary</span>
                        <span class="badge badge-float">${totalItems} Items</span>
                    </div>
                    <div style="clear: both;"></div>
                    <div class="summary-row">
                        <span class="summary-label">Subtotal</span>
                        <span class="summary-value">${formatLkr(params.order.subtotal)}</span>
                    </div>
                    <div class="summary-row">
                        <span class="summary-label">Shipping Fee</span>
                        <span class="summary-value">${formatLkr(params.order.shippingFee)}</span>
                    </div>
                    <p class="summary-savings">You Saved ${formatLkr(0)} on this order!</p>
                    <div class="summary-total">
                        <span class="summary-total-label">Total</span>
                        <span class="summary-total-value">${formatLkr(params.order.total)}</span>
                    </div>
                </div>

                <div class="divider"></div>

                <div class="section">
                    <p class="section-title" style="margin: 0 0 4px 0;">Payment Method</p>
                    <p class="info-line">${params.paymentLabel}</p>
                </div>

                <div class="divider"></div>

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
                    <a href="https://www.facebook.com/Portaldotlk" target="_blank"><img src="https://media.portal.lk/General/Public/facebook-02.png" alt="Facebook"></a>
                    <a href="https://www.instagram.com/portaldotlk/" target="_blank"><img src="https://media.portal.lk/General/Public/instagram.png" alt="Instagram"></a>
                    <a href="https://x.com/Portaldotlk" target="_blank"><img src="https://media.portal.lk/General/Public/new-twitter.png" alt="X"></a>
                    <a href="https://www.tiktok.com/@portaldotlk" target="_blank"><img src="https://media.portal.lk/General/Public/tiktok.png" alt="TikTok"></a>
                    <a href="https://www.youtube.com/@Portaldotlk" target="_blank"><img src="https://media.portal.lk/General/Public/youtube.png" alt="YouTube"></a>
                    <a href="https://www.linkedin.com/company/portaldotlk/" target="_blank"><img src="https://media.portal.lk/General/Public/linkedin-01.png" alt="LinkedIn"></a>
                </div>
                <div class="legal-links">
                    <a href="#">Privacy Policy</a>
                    <a href="#">Terms & Conditions</a>
                </div>
                <div class="legal-links">
                    <a href="#">Return & Refund Policy</a>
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

  async sendOrderCancelledEmail(orderId: string): Promise<void> {
    try {
      if (
        !process.env.ZEPTOMAIL_SMTP_USER ||
        !process.env.ZEPTOMAIL_SMTP_PASS
      ) {
        this.logger.log(
          `[DEV MODE] Order Cancelled Email would be sent for order ${orderId}`,
        );
        return;
      }

      const order = await this.prisma.order.findFirst({
        where: {
          OR: [{ id: orderId }, { orderId: orderId }, { orderNumber: orderId }],
        },
        include: {
          purchase: {
            select: {
              purchaseId: true,
              deliveryMode: true,
              paymentMethod: true,
              contactNumber: true,
              deliveryAddress: {
                select: {
                  contactName: true,
                  contactNumber: true,
                  addressLine1: true,
                  addressLine2: true,
                  city: { select: { name: true } },
                  district: { select: { name: true } },
                  province: { select: { name: true } },
                },
              },
              pickupPoint: {
                select: {
                  name: true,
                  address: true,
                  phoneNumbers: true,
                },
              },
              user: { select: { email: true, fullName: true } },
            },
          },
          seller: {
            select: {
              store: { select: { storeName: true, logo: true } },
            },
          },
          items: true,
        },
      });

      if (!order || !order.purchase || !order.purchase.user?.email) {
        this.logger.warn(
          `Cannot send order cancelled email: order or buyer email not found for ${orderId}`,
        );
        return;
      }

      const purchase = order.purchase as any;
      const buyerEmail = purchase.user.email;
      const buyerName = purchase.user.fullName || 'Valued Customer';

      const formattedDate = new Date(order.createdAt).toLocaleDateString(
        'en-US',
        {
          year: 'numeric',
          month: 'long',
          day: 'numeric',
        },
      );
      const formattedTime = new Date(order.createdAt).toLocaleTimeString(
        'en-US',
        {
          hour: 'numeric',
          minute: '2-digit',
        },
      );

      const addressType =
        purchase.deliveryMode === 'HOME_DELIVERY' ? 'Home' : 'Pickup Point';
      const paymentLabel =
        purchase.paymentMethod === 'CASH_ON_DELIVERY'
          ? 'Cash on delivery'
          : 'Card';

      let addressName = buyerName;
      let addressContact = purchase.contactNumber || '';
      let addressText = '';

      if (
        purchase.deliveryMode === 'HOME_DELIVERY' &&
        purchase.deliveryAddress
      ) {
        addressName = purchase.deliveryAddress.contactName;
        addressContact = purchase.deliveryAddress.contactNumber;
        const lines = [
          purchase.deliveryAddress.addressLine1,
          purchase.deliveryAddress.addressLine2,
          purchase.deliveryAddress.city?.name,
          purchase.deliveryAddress.district?.name,
          purchase.deliveryAddress.province?.name,
        ];
        addressText = lines.filter(Boolean).join(', ');
      } else if (purchase.pickupPoint) {
        addressName = purchase.pickupPoint.name;
        addressContact = purchase.pickupPoint.phoneNumbers?.[0] || '';
        addressText = [purchase.pickupPoint.name, purchase.pickupPoint.address]
          .filter(Boolean)
          .join(', ');
      }

      const displayItems = (order.items ?? []).map((item) => ({
        productName: item.productName,
        variantName: item.variantName,
        variantOptions:
          (item.variantOptions as Array<{
            levelName: string;
            value: string;
          }>) ?? null,
        imageUrl: item.imageUrl,
        quantity: item.quantity,
        unitPrice: Number(item.unitPrice),
        subtotal: Number(item.subtotal),
        cancellationNote: item.cancellationNote,
        cancelledAt: item.updatedAt,
      }));

      const subtotal = displayItems.reduce(
        (s, i) => s + i.unitPrice * i.quantity,
        0,
      );
      const shippingFee = Number(order.shippingFee);
      const total = subtotal + shippingFee;

      const html = this.buildCancelledOrderEmailTemplate({
        buyerName,
        orderId: order.orderId,
        formattedDate,
        formattedTime,
        addressType,
        addressName,
        addressText,
        contactNumber: addressContact,
        paymentLabel,
        order: {
          orderId: order.orderId,
          subtotal,
          shippingFee,
          total,
          seller: order.seller,
          items: displayItems,
        },
        title: 'Your order has been cancelled',
        messageParts: [
          `Hi ${buyerName},`,
          `Your order <strong>#${order.orderId}</strong> has been cancelled as requested.`,
          "You don't need to take any further action for this order.",
          'Thank you for choosing Portal. We hope to see you again soon.',
        ],
        buttonText: 'Track Order',
        isPartial: false,
      });

      const mailOptions = {
        from: process.env.MAIL_FROM || 'Portal <noreply@portal.lk>',
        to: buyerEmail,
        subject: `Your order ${order.orderId} has been cancelled`,
        html,
        text: `Hi ${buyerName}, your order ${order.orderId} has been cancelled as requested. You don't need to take any further action for this order. Thank you for choosing Portal.`,
      };

      this.logger.log(
        `Sending order cancelled email to ${buyerEmail} for order ${orderId}`,
      );
      const info = await this.transporter.sendMail(mailOptions);
      if (info.accepted && info.accepted.length > 0) {
        this.logger.log(
          `Order cancelled email sent successfully to ${buyerEmail}`,
        );
      }
    } catch (error) {
      this.logger.error(
        `Failed to send order cancelled email for ${orderId}:`,
        error.message,
      );
    }
  }

  async sendOrderPartiallyCancelledEmail(orderId: string): Promise<void> {
    try {
      if (
        !process.env.ZEPTOMAIL_SMTP_USER ||
        !process.env.ZEPTOMAIL_SMTP_PASS
      ) {
        this.logger.log(
          `[DEV MODE] Order Partially Cancelled Email would be sent for order ${orderId}`,
        );
        return;
      }

      const order = await this.prisma.order.findFirst({
        where: {
          OR: [{ id: orderId }, { orderId: orderId }, { orderNumber: orderId }],
        },
        include: {
          purchase: {
            select: {
              purchaseId: true,
              deliveryMode: true,
              paymentMethod: true,
              contactNumber: true,
              deliveryAddress: {
                select: {
                  contactName: true,
                  contactNumber: true,
                  addressLine1: true,
                  addressLine2: true,
                  city: { select: { name: true } },
                  district: { select: { name: true } },
                  province: { select: { name: true } },
                },
              },
              pickupPoint: {
                select: {
                  name: true,
                  address: true,
                  phoneNumbers: true,
                },
              },
              user: { select: { email: true, fullName: true } },
            },
          },
          seller: {
            select: {
              store: { select: { storeName: true, logo: true } },
            },
          },
          items: true,
        },
      });

      if (!order || !order.purchase || !order.purchase.user?.email) {
        this.logger.warn(
          `Cannot send order partially cancelled email: order or buyer email not found for ${orderId}`,
        );
        return;
      }

      const purchase = order.purchase as any;
      const buyerEmail = purchase.user.email;
      const buyerName = purchase.user.fullName || 'Valued Customer';

      const formattedDate = new Date(order.createdAt).toLocaleDateString(
        'en-US',
        {
          year: 'numeric',
          month: 'long',
          day: 'numeric',
        },
      );
      const formattedTime = new Date(order.createdAt).toLocaleTimeString(
        'en-US',
        {
          hour: 'numeric',
          minute: '2-digit',
        },
      );

      const addressType =
        purchase.deliveryMode === 'HOME_DELIVERY' ? 'Home' : 'Pickup Point';
      const paymentLabel =
        purchase.paymentMethod === 'CASH_ON_DELIVERY'
          ? 'Cash on delivery'
          : 'Card';

      let addressName = buyerName;
      let addressContact = purchase.contactNumber || '';
      let addressText = '';

      if (
        purchase.deliveryMode === 'HOME_DELIVERY' &&
        purchase.deliveryAddress
      ) {
        addressName = purchase.deliveryAddress.contactName;
        addressContact = purchase.deliveryAddress.contactNumber;
        const lines = [
          purchase.deliveryAddress.addressLine1,
          purchase.deliveryAddress.addressLine2,
          purchase.deliveryAddress.city?.name,
          purchase.deliveryAddress.district?.name,
          purchase.deliveryAddress.province?.name,
        ];
        addressText = lines.filter(Boolean).join(', ');
      } else if (purchase.pickupPoint) {
        addressName = purchase.pickupPoint.name;
        addressContact = purchase.pickupPoint.phoneNumbers?.[0] || '';
        addressText = [purchase.pickupPoint.name, purchase.pickupPoint.address]
          .filter(Boolean)
          .join(', ');
      }

      const activeItems = (order.items ?? []).filter(
        (i) =>
          i.status !== OrderItemStatus.CANCELLED &&
          i.status !== OrderItemStatus.REJECTED,
      );
      const cancelledItems = (order.items ?? []).filter(
        (i) => i.status === OrderItemStatus.CANCELLED,
      );

      const activeItemTotals = activeItems.map((item) => ({
        productName: item.productName,
        variantName: item.variantName,
        variantOptions:
          (item.variantOptions as Array<{
            levelName: string;
            value: string;
          }>) ?? null,
        imageUrl: item.imageUrl,
        quantity: item.quantity,
        unitPrice: Number(item.unitPrice),
        subtotal: Number(item.subtotal),
      }));

      const cancelledItemTotals = cancelledItems.map((item) => ({
        productName: item.productName,
        variantName: item.variantName,
        variantOptions:
          (item.variantOptions as Array<{
            levelName: string;
            value: string;
          }>) ?? null,
        imageUrl: item.imageUrl,
        quantity: item.quantity,
        unitPrice: Number(item.unitPrice),
        subtotal: Number(item.subtotal),
        cancellationNote: item.cancellationNote,
        cancelledAt: item.updatedAt,
      }));

      const subtotal = activeItemTotals.reduce(
        (s, i) => s + i.unitPrice * i.quantity,
        0,
      );
      const shippingFee = Number(order.shippingFee);
      const total = subtotal + shippingFee;

      const html = this.buildCancelledOrderEmailTemplate({
        buyerName,
        orderId: order.orderId,
        formattedDate,
        formattedTime,
        addressType,
        addressName,
        addressText,
        contactNumber: addressContact,
        paymentLabel,
        order: {
          orderId: order.orderId,
          subtotal,
          shippingFee,
          total,
          seller: order.seller,
          items: activeItemTotals,
          cancelledItems: cancelledItemTotals,
        },
        title: 'Some Items in Your Order Were Canceled',
        messageParts: [
          `Hi ${buyerName},`,
          `Some items in your order <strong>#${order.orderId}</strong> have been cancelled as requested.`,
          "Any remaining items in your order will continue to be processed as usual. We'll keep you updated as they progress.",
          'Thank you for choosing Portal.',
        ],
        buttonText: 'Track Order',
        isPartial: true,
      });

      const mailOptions = {
        from: process.env.MAIL_FROM || 'Portal <noreply@portal.lk>',
        to: buyerEmail,
        subject: `Some items in your order ${order.orderId} have been cancelled`,
        html,
        text: `Hi ${buyerName}, some items in your order ${order.orderId} have been cancelled as requested. Any remaining items will continue to be processed. Thank you for choosing Portal.`,
      };

      this.logger.log(
        `Sending order partially cancelled email to ${buyerEmail} for order ${orderId}`,
      );
      const info = await this.transporter.sendMail(mailOptions);
      if (info.accepted && info.accepted.length > 0) {
        this.logger.log(
          `Order partially cancelled email sent successfully to ${buyerEmail}`,
        );
      }
    } catch (error) {
      this.logger.error(
        `Failed to send order partially cancelled email for ${orderId}:`,
        error.message,
      );
    }
  }

  private buildCancelledOrderEmailTemplate(params: {
    buyerName: string;
    orderId: string;
    formattedDate: string;
    formattedTime: string;
    addressType: string;
    addressName: string;
    addressText: string;
    contactNumber: string;
    paymentLabel: string;
    order: {
      orderId: string;
      subtotal: number;
      shippingFee: number;
      total: number;
      seller: { store: { storeName: string; logo: string | null } };
      items: Array<{
        productName: string;
        variantName: string | null;
        variantOptions: Array<{ levelName: string; value: string }> | null;
        imageUrl: string | null;
        quantity: number;
        unitPrice: number;
        subtotal: number;
      }>;
      cancelledItems?: Array<{
        productName: string;
        variantName: string | null;
        variantOptions: Array<{ levelName: string; value: string }> | null;
        imageUrl: string | null;
        quantity: number;
        unitPrice: number;
        subtotal: number;
        cancellationNote: string | null;
        cancelledAt: Date;
      }>;
    };
    title: string;
    messageParts: string[];
    buttonText: string;
    isPartial: boolean;
  }): string {
    const formatLkr = (value: number) =>
      'Rs. ' +
      value.toLocaleString('en-LK', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });

    const sellerName = params.order.seller?.store?.storeName ?? '';

    const formatCancellationDate = (date: Date) => {
      const d = new Date(date);
      return d.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      });
    };

    const formatCancellationTime = (date: Date) => {
      const d = new Date(date);
      return d.toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit',
      });
    };

    const totalItems = [
      ...(params.order.items ?? []),
      ...(params.order.cancelledItems ?? []),
    ].reduce((s, i) => s + i.quantity, 0);

    return `
<html>
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="initial-scale=1, width=device-width">
    <meta name="color-scheme" content="light dark">
    <meta name="supported-color-schemes" content="light dark">
    <style>
        :root { color-scheme: light dark; supported-color-schemes: light dark; }
        body { margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; background-color: transparent !important; }
        .email-wrapper { background-color: transparent !important; padding: 0; }
        .email-template { width: 100%; max-width: 600px; margin: 0 auto; background-color: transparent !important; padding: 0; border-radius: 12px; border: 0.5px solid #e2e8f0; box-shadow: 0px 1px 2px rgba(0,0,0,0.05); overflow: hidden; }
        .header { background-color: #6b53ff; padding: 16px; text-align: center; border-radius: 12px 12px 0 0; }
        .header img { max-width: 160px; }
        .content-wrapper { padding: 24px 24px 0px 24px; }
        .title { margin: 0 0 24px 0; font-size: 30px; letter-spacing: -0.01em; line-height: 105%; color: #0b121f; font-weight: bold; }
        .text { margin: 0 0 16px 0; font-size: 18px; letter-spacing: 0.01em; line-height: 135%; color: #4b5563; }
        .text strong { color: #0b121f; }
        .btn-container { margin: 0 0 36px 0; }
        .btn { display: inline-block; background-color: #6b53ff; color: #ffffff !important; text-decoration: none; font-size: 16px; font-weight: 600; padding: 12px 28px; border-radius: 8px; }
        .link { color: #6b53ff; text-decoration: none; }
        .divider { height: 1px; background-color: #e2e8f0; margin: 0 0 28px 0; }
        .section { margin: 0 0 28px 0; }
        .section-title-row { margin: 0 0 12px 0; }
        .section-title { font-size: 18px; font-weight: 600; color: #0b121f; letter-spacing: 0.01em; }
        .badge { display: inline-block; margin-left: 8px; background-color: #f5f5f5; border-radius: 999px; padding: 4px 12px; font-size: 13px; font-weight: 500; color: #0b121f; }
        .badge-float { float: right; }
        .info-line { margin: 0 0 6px 0; font-size: 16px; color: #4b5563; line-height: 135%; }
        .info-line:last-child { margin-bottom: 0; }
        .order-item { display: table; width: 100%; }
        .order-item-spaced { margin-bottom: 16px; padding-bottom: 16px; border-bottom: 1px solid #e2e8f0; }
        .item-image { display: table-cell; width: 72px; min-width: 72px; height: 72px; border-radius: 8px; object-fit: cover; vertical-align: top; }
        .item-image-placeholder { background-color: #f5f5f5; }
        .item-details { display: table-cell; vertical-align: top; padding-left: 16px; }
        .item-name { margin: 0 0 6px 0; font-size: 16px; font-weight: 600; color: #0b121f; line-height: 135%; }
        .item-variant { margin: 0 0 2px 0; font-size: 14px; color: #6b7280; line-height: 135%; }
        .item-variant-label { color: #4b5563; font-weight: 500; }
        .item-price { margin: 8px 0 0 0; font-size: 16px; font-weight: 600; color: #6b53ff; }
        .item-qty { margin: 2px 0 0 0; font-size: 14px; color: #6b7280; }
        .summary-row { display: table; width: 100%; margin: 0 0 12px 0; font-size: 16px; color: #0b121f; }
        .summary-row:last-child { margin-bottom: 0; }
        .summary-label { display: table-cell; text-align: left; }
        .summary-value { display: table-cell; text-align: right; }
        .summary-total { display: table; width: 100%; padding-top: 12px; border-top: 1px solid #e2e8f0; }
        .summary-total-label { display: table-cell; text-align: left; font-size: 18px; font-weight: 600; color: #0b121f; }
        .summary-total-value { display: table-cell; text-align: right; font-size: 22px; font-weight: bold; color: #0b121f; }
        .help-row { display: table; width: 100%; }
        .help-text { display: table-cell; vertical-align: middle; }
        .help-btn-cell { display: table-cell; vertical-align: middle; text-align: right; white-space: nowrap; width: 1%; }
        .btn-outline { display: inline-block; border: 1px solid #6b53ff; color: #6b53ff !important; text-decoration: none; font-size: 15px; font-weight: 600; padding: 10px 22px; border-radius: 8px; margin-left: 16px; }
        .signature { margin-top: 4px; }
        .signature-text { margin: 0 0 6px 0; font-size: 18px; letter-spacing: 0.02em; line-height: 130%; color: #4b5563; }
        .signature-name { margin: 0; font-size: 18px; letter-spacing: 0.02em; line-height: 130%; color: #0b121f; font-weight: 500; }
        .footer { text-align: center; padding: 16px 24px 24px 24px; margin-top: 0; }
        .app-title { font-size: 14px; font-weight: 400; color: #0b121f; margin-bottom: 16px; }
        .app-links { text-align: center; margin: 20px 0; white-space: nowrap; }
        .app-links a { display: inline-block; text-decoration: none; margin: 0 8px; }
        .app-links img { max-height: 40px; width: auto; max-width: 42vw; vertical-align: middle; }
        .footer-title { margin: 24px 0 16px 0; font-size: 14px; font-weight: 600; letter-spacing: 0.02em; line-height: 130%; text-transform: capitalize; color: #0b121f; }
        .social-links { text-align: center; margin: 20px 0; }
        .social-links a { text-decoration: none; margin: 0 5px; display: inline-block; }
        .social-links img { width: 24px; height: 24px; vertical-align: middle; transition: opacity 0.2s; }
        .social-links img:hover { opacity: 0.7; }
        .legal-links { margin: 0 0 8px 0; }
        .legal-links a { color: #4b5563; text-decoration: none; font-size: 12px; padding: 0 8px; }
        .copyright { margin: 0; font-size: 14px; letter-spacing: 0.02em; line-height: 130%; text-transform: capitalize; color: #4b5563; background-color: #f5f5f5; width: 100%; padding: 10px 0; text-align: center; border-top: 1px solid #e2e8f0; }

        @media (prefers-color-scheme: dark) {
            .email-template { border-color: #3a3a3c !important; }
            .title { color: #ffffff !important; }
            .text { color: #b4b4b8 !important; }
            .text strong { color: #ffffff !important; }
            .link { color: #8b7cff !important; }
            .divider { background-color: #3a3a3c !important; }
            .section-title { color: #ffffff !important; }
            .badge { background-color: #2c2c2e !important; color: #ffffff !important; }
            .info-line { color: #b4b4b8 !important; }
            .order-item-spaced { border-bottom-color: #3a3a3c !important; }
            .item-image-placeholder { background-color: #2c2c2e !important; }
            .item-name { color: #ffffff !important; }
            .item-variant { color: #9a9aa0 !important; }
            .item-variant-label { color: #b4b4b8 !important; }
            .item-price { color: #8b7cff !important; }
            .item-qty { color: #9a9aa0 !important; }
            .summary-row { color: #ffffff !important; }
            .summary-total { border-top-color: #3a3a3c !important; }
            .summary-total-label, .summary-total-value { color: #ffffff !important; }
            .btn-outline { color: #8b7cff !important; border-color: #8b7cff !important; }
            .signature-text { color: #b4b4b8 !important; }
            .signature-name { color: #ffffff !important; }
            .app-title { color: #ffffff !important; }
            .footer-title { color: #ffffff !important; }
            .legal-links a { color: #b4b4b8 !important; }
            .copyright { color: #b4b4b8 !important; background-color: #2c2c2e !important; border-top-color: #3a3a3c !important; }
        }
    </style>
</head>
<body>
    <div class="email-wrapper">
        <div class="email-template">
            <div class="header">
                <img src="https://media.portal.lk/General/Public/Portal%20Logo%20White%20PNG.png" alt="Portal Logo" style="filter: none; max-width: 160px;">
            </div>

            <div class="content-wrapper">
                <h1 class="title">${params.title}</h1>

                ${params.messageParts.map((p) => `<p class="text">${p}</p>`).join('')}

                <div class="btn-container">
                    <a href="https://portal.lk" class="btn">${params.buttonText}</a>
                </div>

                <div class="divider"></div>

                <div class="section" style="background-color:#eff6ff;border-radius:12px;padding:14px;margin-left:16px;margin-right:16px;">
                    <div class="row-view" style="gap:10px;">
                        <img src="https://media.portal.lk/General/Public/info-icon.png" alt="" width="16" height="16" style="flex-shrink:0;" onerror="this.style.display='none'" />
                        <span style="font-size:14px;font-weight:bold;color:#1d4ed8;">Note</span>
                    </div>
                    <p style="font-size:14px;color:#4b5563;line-height:135%;margin:0;">If you paid by card, your refund will be credited to the original payment method within 7 to 14 business days. The exact timing may vary depending on your bank or card issuer.</p>
                </div>

                <div class="divider"></div>

                <div class="section">
                    <div class="section-title-row">
                        <span class="section-title">Delivery Address</span>
                        <span class="badge">${params.addressType}</span>
                    </div>
                    <p class="info-line">${params.addressName}</p>
                    <p class="info-line">${params.contactNumber}</p>
                    <p class="info-line">${params.addressText}</p>
                </div>

                <div class="divider"></div>

                ${
                  sellerName
                    ? `
                <div class="section">
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                        <tr>
                            <td width="20" style="padding-right:8px;vertical-align:middle;">
                                <img src="https://media.portal.lk/General/Public/store-icon.png" alt="" width="20" height="20" style="display:block;" onerror="this.style.display='none'" />
                            </td>
                            <td style="font-size:14px;font-weight:bold;color:#0b121f;">${sellerName}</td>
                        </tr>
                    </table>
                </div>
                `
                    : ''
                }

                <div class="divider"></div>

                <div class="section">
                    ${params.order.items
                      .map(
                        (item, idx, arr) => `
                    <div class="order-item${idx < arr.length - 1 ? ' order-item-spaced' : ''}">
                        ${item.imageUrl ? `<img src="${item.imageUrl}" alt="${item.productName}" class="item-image">` : `<div class="item-image item-image-placeholder"></div>`}
                        <div class="item-details">
                            <p class="item-name">${item.productName}</p>
                            ${item.variantOptions && item.variantOptions.length > 0 ? item.variantOptions.map((opt) => `<p class="item-variant"><span class="item-variant-label">${opt.levelName}:</span> ${opt.value}</p>`).join('') : item.variantName ? `<p class="item-variant">${item.variantName}</p>` : ''}
                            <p class="item-price">${formatLkr(item.unitPrice)}</p>
                            <p class="item-qty">Qty: ${item.quantity}</p>
                        </div>
                    </div>
                    `,
                      )
                      .join('')}
                    ${
                      params.order.cancelledItems &&
                      params.order.cancelledItems.length > 0
                        ? params.order.cancelledItems
                            .map(
                              (item, idx, arr) => `
                    <div class="order-item${idx < arr.length - 1 ? ' order-item-spaced' : ''}" style="margin-top:16px;">
                        ${item.imageUrl ? `<img src="${item.imageUrl}" alt="${item.productName}" class="item-image">` : `<div class="item-image item-image-placeholder"></div>`}
                        <div class="item-details">
                            <p class="item-name">${item.productName}</p>
                            ${item.variantOptions && item.variantOptions.length > 0 ? item.variantOptions.map((opt) => `<p class="item-variant"><span class="item-variant-label">${opt.levelName}:</span> ${opt.value}</p>`).join('') : item.variantName ? `<p class="item-variant">${item.variantName}</p>` : ''}
                            <p class="item-price">${formatLkr(item.unitPrice)}</p>
                            <p class="item-qty">Qty: ${item.quantity}</p>
                            ${
                              item.cancellationNote
                                ? `
                            <div class="row-view9" style="margin-top:8px;">
                                <img src="https://media.portal.lk/General/Public/cancel-icon.png" alt="" width="16" height="16" style="flex-shrink:0;display:block;" onerror="this.style.display='none'" />
                                <div style="display:flex;flex-direction:column;gap:2px;">
                                    <span style="font-size:14px;font-weight:600;color:#0b121f;">Item Cancelled</span>
                                    <span style="font-size:12px;color:#4b5563;">The item was cancelled due to: "${item.cancellationNote}"</span>
                                    <span style="font-size:10px;color:#6b7280;">${formatCancellationDate(item.cancelledAt)} at ${formatCancellationTime(item.cancelledAt)}</span>
                                </div>
                            </div>
                            `
                                : ''
                            }
                        </div>
                    </div>
                    `,
                            )
                            .join('')
                        : ''
                    }
                </div>

                <div class="divider"></div>

                <div class="section">
                    <div class="section-title-row">
                        <span class="section-title">Order Summary</span>
                        <span class="badge badge-float">${totalItems} Items</span>
                    </div>
                    <div style="clear: both;"></div>
                    <div class="summary-row">
                        <span class="summary-label">Subtotal</span>
                        <span class="summary-value">${formatLkr(params.order.subtotal)}</span>
                    </div>
                    <div class="summary-row">
                        <span class="summary-label">Shipping Fee</span>
                        <span class="summary-value">${formatLkr(params.order.shippingFee)}</span>
                    </div>
                    <div class="summary-total">
                        <span class="summary-total-label">Total</span>
                        <span class="summary-total-value">${formatLkr(params.order.total)}</span>
                    </div>
                </div>

                <div class="divider"></div>

                <div class="section">
                    <p class="section-title" style="margin: 0 0 4px 0;">Payment Method</p>
                    <p class="info-line">${params.paymentLabel}</p>
                </div>

                <div class="divider"></div>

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
                    <a href="https://www.facebook.com/Portaldotlk" target="_blank"><img src="https://media.portal.lk/General/Public/facebook-02.png" alt="Facebook"></a>
                    <a href="https://www.instagram.com/portaldotlk/" target="_blank"><img src="https://media.portal.lk/General/Public/instagram.png" alt="Instagram"></a>
                    <a href="https://x.com/Portaldotlk" target="_blank"><img src="https://media.portal.lk/General/Public/new-twitter.png" alt="X"></a>
                    <a href="https://www.tiktok.com/@portaldotlk" target="_blank"><img src="https://media.portal.lk/General/Public/tiktok.png" alt="TikTok"></a>
                    <a href="https://www.youtube.com/@Portaldotlk" target="_blank"><img src="https://media.portal.lk/General/Public/youtube.png" alt="YouTube"></a>
                    <a href="https://www.linkedin.com/company/portaldotlk/" target="_blank"><img src="https://media.portal.lk/General/Public/linkedin-01.png" alt="LinkedIn"></a>
                </div>
                <div class="legal-links">
                    <a href="#">Privacy Policy</a>
                    <a href="#">Terms & Conditions</a>
                </div>
                <div class="legal-links">
                    <a href="#">Return & Refund Policy</a>
                    <a href="#">Warranty policy</a>
                </div>
            </div>

            <div class="copyright">Copyright Â© 2026 Portal. All Rights Reserved</div>
        </div>
    </div>
</body>
</html>
    `;
  }

  async sendOrderPartiallyAcceptedEmail(orderId: string): Promise<void> {
    try {
      if (
        !process.env.ZEPTOMAIL_SMTP_USER ||
        !process.env.ZEPTOMAIL_SMTP_PASS
      ) {
        this.logger.log(
          `[DEV MODE] Order Partially Accepted Email would be sent for order ${orderId}`,
        );
        return;
      }

      const order = await this.prisma.order.findFirst({
        where: {
          OR: [{ id: orderId }, { orderId: orderId }, { orderNumber: orderId }],
        },
        include: {
          purchase: {
            select: {
              purchaseId: true,
              deliveryMode: true,
              paymentMethod: true,
              contactNumber: true,
              deliveryAddress: {
                select: {
                  contactName: true,
                  contactNumber: true,
                  addressLine1: true,
                  addressLine2: true,
                  city: { select: { name: true } },
                  district: { select: { name: true } },
                  province: { select: { name: true } },
                },
              },
              pickupPoint: {
                select: {
                  name: true,
                  address: true,
                  phoneNumbers: true,
                },
              },
              user: { select: { email: true, fullName: true } },
            },
          },
          seller: {
            select: {
              store: { select: { storeName: true, logo: true } },
            },
          },
          items: true,
        },
      });

      if (!order || !order.purchase || !order.purchase.user?.email) {
        this.logger.warn(
          `Cannot send order partially accepted email: order or buyer email not found for ${orderId}`,
        );
        return;
      }

      const purchase = order.purchase as any;
      const buyerEmail = purchase.user.email;
      const buyerName = purchase.user.fullName || 'Valued Customer';

      const formattedDate = new Date(order.createdAt).toLocaleDateString(
        'en-US',
        {
          year: 'numeric',
          month: 'long',
          day: 'numeric',
        },
      );
      const formattedTime = new Date(order.createdAt).toLocaleTimeString(
        'en-US',
        {
          hour: 'numeric',
          minute: '2-digit',
        },
      );

      const addressType =
        purchase.deliveryMode === 'HOME_DELIVERY' ? 'Home' : 'Pickup Point';
      const paymentLabel =
        purchase.paymentMethod === 'CASH_ON_DELIVERY'
          ? 'Cash on delivery'
          : 'Card';

      let addressName = buyerName;
      let addressContact = purchase.contactNumber || '';
      let addressText = '';

      if (
        purchase.deliveryMode === 'HOME_DELIVERY' &&
        purchase.deliveryAddress
      ) {
        addressName = purchase.deliveryAddress.contactName;
        addressContact = purchase.deliveryAddress.contactNumber;
        const lines = [
          purchase.deliveryAddress.addressLine1,
          purchase.deliveryAddress.addressLine2,
          purchase.deliveryAddress.city?.name,
          purchase.deliveryAddress.district?.name,
          purchase.deliveryAddress.province?.name,
        ];
        addressText = lines.filter(Boolean).join(', ');
      } else if (purchase.pickupPoint) {
        addressName = purchase.pickupPoint.name;
        addressContact = purchase.pickupPoint.phoneNumbers?.[0] || '';
        addressText = [purchase.pickupPoint.name, purchase.pickupPoint.address]
          .filter(Boolean)
          .join(', ');
      }

      const acceptedItems = (order.items ?? []).filter(
        (i) => i.status === OrderItemStatus.ACCEPTED,
      );
      const rejectedItems = (order.items ?? []).filter(
        (i) => i.status === OrderItemStatus.REJECTED,
      );

      const acceptedItemTotals = acceptedItems.map((item) => ({
        productName: item.productName,
        variantName: item.variantName,
        variantOptions:
          (item.variantOptions as Array<{
            levelName: string;
            value: string;
          }>) ?? null,
        imageUrl: item.imageUrl,
        quantity: item.quantity,
        unitPrice: Number(item.unitPrice),
        subtotal: Number(item.subtotal),
      }));

      const rejectedItemTotals = rejectedItems.map((item) => ({
        productName: item.productName,
        variantName: item.variantName,
        variantOptions:
          (item.variantOptions as Array<{
            levelName: string;
            value: string;
          }>) ?? null,
        imageUrl: item.imageUrl,
        quantity: item.quantity,
        unitPrice: Number(item.unitPrice),
        subtotal: Number(item.subtotal),
        cancellationNote: item.cancellationNote,
        cancelledAt: item.updatedAt,
      }));

      const subtotal = acceptedItemTotals.reduce(
        (s, i) => s + i.unitPrice * i.quantity,
        0,
      );
      const shippingFee = Number(order.shippingFee);
      const total = subtotal + shippingFee;

      const html = this.buildPartiallyAcceptedEmailTemplate({
        buyerName,
        orderId: order.orderId,
        formattedDate,
        formattedTime,
        addressType,
        addressName,
        addressText,
        contactNumber: addressContact,
        paymentLabel,
        order: {
          orderId: order.orderId,
          subtotal,
          shippingFee,
          total,
          seller: order.seller,
          items: acceptedItemTotals,
          rejectedItems: rejectedItemTotals,
        },
        title:
          'Some items in your order were accepted and others were rejected',
        messageParts: [
          `Hi ${buyerName},`,
          `The seller has reviewed your order <strong>#${order.orderId}</strong>.`,
          'Some items in your order have been accepted. Other items were rejected because the seller was unable to fulfil them.',
          "The accepted items will continue to be processed. We'll notify you once they're on their way.",
          'Any cancelled or rejected items will not be processed further.',
          'Thank you for choosing Portal.',
        ],
        buttonText: 'Track Order',
      });

      const mailOptions = {
        from: process.env.MAIL_FROM || 'Portal <noreply@portal.lk>',
        to: buyerEmail,
        subject: `Some items in your order ${order.orderId} were accepted and others were rejected`,
        html,
        text: `Hi ${buyerName}, the seller has reviewed your order ${order.orderId}. Some items were accepted and others were rejected. Accepted items will continue to be processed. Thank you for choosing Portal.`,
      };

      this.logger.log(
        `Sending order partially accepted email to ${buyerEmail} for order ${orderId}`,
      );
      const info = await this.transporter.sendMail(mailOptions);
      if (info.accepted && info.accepted.length > 0) {
        this.logger.log(
          `Order partially accepted email sent successfully to ${buyerEmail}`,
        );
      }
    } catch (error) {
      this.logger.error(
        `Failed to send order partially accepted email for ${orderId}:`,
        error.message,
      );
    }
  }

  private buildPartiallyAcceptedEmailTemplate(params: {
    buyerName: string;
    orderId: string;
    formattedDate: string;
    formattedTime: string;
    addressType: string;
    addressName: string;
    addressText: string;
    contactNumber: string;
    paymentLabel: string;
    order: {
      orderId: string;
      subtotal: number;
      shippingFee: number;
      total: number;
      seller: { store: { storeName: string; logo: string | null } };
      items: Array<{
        productName: string;
        variantName: string | null;
        variantOptions: Array<{ levelName: string; value: string }> | null;
        imageUrl: string | null;
        quantity: number;
        unitPrice: number;
        subtotal: number;
      }>;
      rejectedItems?: Array<{
        productName: string;
        variantName: string | null;
        variantOptions: Array<{ levelName: string; value: string }> | null;
        imageUrl: string | null;
        quantity: number;
        unitPrice: number;
        subtotal: number;
        cancellationNote: string | null;
        cancelledAt: Date;
      }>;
    };
    title: string;
    messageParts: string[];
    buttonText: string;
  }): string {
    const formatLkr = (value: number) =>
      'Rs. ' +
      value.toLocaleString('en-LK', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });

    const sellerName = params.order.seller?.store?.storeName ?? '';

    const formatRejectionDate = (date: Date) => {
      const d = new Date(date);
      return d.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      });
    };

    const formatRejectionTime = (date: Date) => {
      const d = new Date(date);
      return d.toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit',
      });
    };

    const totalItems = [
      ...(params.order.items ?? []),
      ...(params.order.rejectedItems ?? []),
    ].reduce((s, i) => s + i.quantity, 0);

    return `
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="initial-scale=1, width=device-width">
    <meta name="color-scheme" content="light dark">
    <meta name="supported-color-schemes" content="light dark">
    <style>
        :root { color-scheme: light dark; supported-color-schemes: light dark; }
        body { margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; background-color: transparent !important; }
        .email-wrapper { background-color: transparent !important; padding: 0; }
        .email-template { width: 100%; max-width: 600px; margin: 0 auto; background-color: transparent !important; padding: 0; border-radius: 12px; border: 0.5px solid #e2e8f0; box-shadow: 0px 1px 2px rgba(0,0,0,0.05); overflow: hidden; }
        .header { background-color: #6b53ff; padding: 16px; text-align: center; border-radius: 12px 12px 0 0; }
        .header img { max-width: 160px; }
        .content-wrapper { padding: 24px 24px 0px 24px; }
        .title { margin: 0 0 24px 0; font-size: 30px; letter-spacing: -0.01em; line-height: 105%; color: #0b121f; font-weight: bold; }
        .text { margin: 0 0 16px 0; font-size: 18px; letter-spacing: 0.01em; line-height: 135%; color: #4b5563; }
        .text strong { color: #0b121f; }
        .btn-container { margin: 0 0 36px 0; }
        .btn { display: inline-block; background-color: #6b53ff; color: #ffffff !important; text-decoration: none; font-size: 16px; font-weight: 600; padding: 12px 28px; border-radius: 8px; }
        .link { color: #6b53ff; text-decoration: none; }
        .divider { height: 1px; background-color: #e2e8f0; margin: 0 0 28px 0; }
        .section { margin: 0 0 28px 0; }
        .section-title-row { margin: 0 0 12px 0; }
        .section-title { font-size: 18px; font-weight: 600; color: #0b121f; letter-spacing: 0.01em; }
        .badge { display: inline-block; margin-left: 8px; background-color: #f5f5f5; border-radius: 999px; padding: 4px 12px; font-size: 13px; font-weight: 500; color: #0b121f; }
        .badge-float { float: right; }
        .info-line { margin: 0 0 6px 0; font-size: 16px; color: #4b5563; line-height: 135%; }
        .info-line:last-child { margin-bottom: 0; }
        .order-item { display: table; width: 100%; }
        .order-item-spaced { margin-bottom: 16px; padding-bottom: 16px; border-bottom: 1px solid #e2e8f0; }
        .item-image { display: table-cell; width: 72px; min-width: 72px; height: 72px; border-radius: 8px; object-fit: cover; vertical-align: top; }
        .item-image-placeholder { background-color: #f5f5f5; }
        .item-details { display: table-cell; vertical-align: top; padding-left: 16px; }
        .item-name { margin: 0 0 6px 0; font-size: 16px; font-weight: 600; color: #0b121f; line-height: 135%; }
        .item-variant { margin: 0 0 2px 0; font-size: 14px; color: #6b7280; line-height: 135%; }
        .item-variant-label { color: #4b5563; font-weight: 500; }
        .item-price { margin: 8px 0 0 0; font-size: 16px; font-weight: 600; color: #6b53ff; }
        .item-qty { margin: 2px 0 0 0; font-size: 14px; color: #6b7280; }
        .summary-row { display: table; width: 100%; margin: 0 0 12px 0; font-size: 16px; color: #0b121f; }
        .summary-row:last-child { margin-bottom: 0; }
        .summary-label { display: table-cell; text-align: left; }
        .summary-value { display: table-cell; text-align: right; }
        .summary-total { display: table; width: 100%; padding-top: 12px; border-top: 1px solid #e2e8f0; }
        .summary-total-label { display: table-cell; text-align: left; font-size: 18px; font-weight: 600; color: #0b121f; }
        .summary-total-value { display: table-cell; text-align: right; font-size: 22px; font-weight: bold; color: #0b121f; }
        .help-row { display: table; width: 100%; }
        .help-text { display: table-cell; vertical-align: middle; }
        .help-btn-cell { display: table-cell; vertical-align: middle; text-align: right; white-space: nowrap; width: 1%; }
        .btn-outline { display: inline-block; border: 1px solid #6b53ff; color: #6b53ff !important; text-decoration: none; font-size: 15px; font-weight: 600; padding: 10px 22px; border-radius: 8px; margin-left: 16px; }
        .signature { margin-top: 4px; }
        .signature-text { margin: 0 0 6px 0; font-size: 18px; letter-spacing: 0.02em; line-height: 130%; color: #4b5563; }
        .signature-name { margin: 0; font-size: 18px; letter-spacing: 0.02em; line-height: 130%; color: #0b121f; font-weight: 500; }
        .footer { text-align: center; padding: 16px 24px 24px 24px; margin-top: 0; }
        .app-title { font-size: 14px; font-weight: 400; color: #0b121f; margin-bottom: 16px; }
        .app-links { text-align: center; margin: 20px 0; white-space: nowrap; }
        .app-links a { display: inline-block; text-decoration: none; margin: 0 8px; }
        .app-links img { max-height: 40px; width: auto; max-width: 42vw; vertical-align: middle; }
        .footer-title { margin: 24px 0 16px 0; font-size: 14px; font-weight: 600; letter-spacing: 0.02em; line-height: 130%; text-transform: capitalize; color: #0b121f; }
        .social-links { text-align: center; margin: 20px 0; }
        .social-links a { text-decoration: none; margin: 0 5px; display: inline-block; }
        .social-links img { width: 24px; height: 24px; vertical-align: middle; transition: opacity 0.2s; }
        .social-links img:hover { opacity: 0.7; }
        .legal-links { margin: 0 0 8px 0; }
        .legal-links a { color: #4b5563; text-decoration: none; font-size: 12px; padding: 0 8px; }
        .copyright { margin: 0; font-size: 14px; letter-spacing: 0.02em; line-height: 130%; text-transform: capitalize; color: #4b5563; background-color: #f5f5f5; width: 100%; padding: 10px 0; text-align: center; border-top: 1px solid #e2e8f0; }

        @media (prefers-color-scheme: dark) {
            .email-template { border-color: #3a3a3c !important; }
            .title { color: #ffffff !important; }
            .text { color: #b4b4b8 !important; }
            .text strong { color: #ffffff !important; }
            .link { color: #8b7cff !important; }
            .divider { background-color: #3a3a3c !important; }
            .section-title { color: #ffffff !important; }
            .badge { background-color: #2c2c2e !important; color: #ffffff !important; }
            .info-line { color: #b4b4b8 !important; }
            .order-item-spaced { border-bottom-color: #3a3a3c !important; }
            .item-image-placeholder { background-color: #2c2c2e !important; }
            .item-name { color: #ffffff !important; }
            .item-variant { color: #9a9aa0 !important; }
            .item-variant-label { color: #b4b4b8 !important; }
            .item-price { color: #8b7cff !important; }
            .item-qty { color: #9a9aa0 !important; }
            .summary-row { color: #ffffff !important; }
            .summary-total { border-top-color: #3a3a3c !important; }
            .summary-total-label, .summary-total-value { color: #ffffff !important; }
            .btn-outline { color: #8b7cff !important; border-color: #8b7cff !important; }
            .signature-text { color: #b4b4b8 !important; }
            .signature-name { color: #ffffff !important; }
            .app-title { color: #ffffff !important; }
            .footer-title { color: #ffffff !important; }
            .legal-links a { color: #b4b4b8 !important; }
            .copyright { color: #b4b4b8 !important; background-color: #2c2c2e !important; border-top-color: #3a3a3c !important; }
        }
    </style>
</head>
<body>
    <div class="email-wrapper">
        <div class="email-template">
            <div class="header">
                <img src="https://media.portal.lk/General/Public/Portal%20Logo%20White%20PNG.png" alt="Portal Logo" style="filter: none; max-width: 160px;">
            </div>

            <div class="content-wrapper">
                <h1 class="title">${params.title}</h1>

                ${params.messageParts.map((p) => `<p class="text">${p}</p>`).join('')}

                <div class="btn-container">
                    <a href="https://portal.lk" class="btn">${params.buttonText}</a>
                </div>

                <div class="divider"></div>

                <div class="section" style="background-color:#eff6ff;border-radius:12px;padding:14px;margin-left:16px;margin-right:16px;">
                    <div class="row-view" style="gap:10px;">
                        <img src="https://media.portal.lk/General/Public/info-icon.png" alt="" width="16" height="16" style="flex-shrink:0;" onerror="this.style.display='none'" />
                        <span style="font-size:14px;font-weight:bold;color:#1d4ed8;">Note</span>
                    </div>
                    <p style="font-size:14px;color:#4b5563;line-height:135%;margin:0;">Your order has been cancelled successfully. If you paid by card, your refund will be credited to the original payment method within 7 to 14 business days. The exact timing may vary depending on your bank or card issuer.</p>
                </div>

                <div class="divider"></div>

                <div class="section">
                    <div class="section-title-row">
                        <span class="section-title">Delivery Address</span>
                        <span class="badge">${params.addressType}</span>
                    </div>
                    <p class="info-line">${params.addressName}</p>
                    <p class="info-line">${params.contactNumber}</p>
                    <p class="info-line">${params.addressText}</p>
                </div>

                <div class="divider"></div>

                ${
                  sellerName
                    ? `
                <div class="section">
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                        <tr>
                            <td width="20" style="padding-right:8px;vertical-align:middle;">
                                <img src="https://media.portal.lk/General/Public/store-icon.png" alt="" width="20" height="20" style="display:block;" onerror="this.style.display='none'" />
                            </td>
                            <td style="font-size:14px;font-weight:bold;color:#0b121f;">${sellerName}</td>
                        </tr>
                    </table>
                </div>
                `
                    : ''
                }

                <div class="divider"></div>

                <div class="section">
                    ${params.order.items
                      .map(
                        (item, idx, arr) => `
                    <div class="order-item${idx < arr.length - 1 ? ' order-item-spaced' : ''}">
                        ${item.imageUrl ? `<img src="${item.imageUrl}" alt="${item.productName}" class="item-image">` : `<div class="item-image item-image-placeholder"></div>`}
                        <div class="item-details">
                            <p class="item-name">${item.productName}</p>
                            ${item.variantOptions && item.variantOptions.length > 0 ? item.variantOptions.map((opt) => `<p class="item-variant"><span class="item-variant-label">${opt.levelName}:</span> ${opt.value}</p>`).join('') : item.variantName ? `<p class="item-variant">${item.variantName}</p>` : ''}
                            <p class="item-price">${formatLkr(item.unitPrice)}</p>
                            <p class="item-qty">Qty: ${item.quantity}</p>
                        </div>
                    </div>
                    `,
                      )
                      .join('')}
                    ${
                      params.order.rejectedItems &&
                      params.order.rejectedItems.length > 0
                        ? params.order.rejectedItems
                            .map(
                              (item, idx, arr) => `
                    <div class="order-item${idx < arr.length - 1 ? ' order-item-spaced' : ''}" style="margin-top:16px;">
                        ${item.imageUrl ? `<img src="${item.imageUrl}" alt="${item.productName}" class="item-image">` : `<div class="item-image item-image-placeholder"></div>`}
                        <div class="item-details">
                            <p class="item-name">${item.productName}</p>
                            ${item.variantOptions && item.variantOptions.length > 0 ? item.variantOptions.map((opt) => `<p class="item-variant"><span class="item-variant-label">${opt.levelName}:</span> ${opt.value}</p>`).join('') : item.variantName ? `<p class="item-variant">${item.variantName}</p>` : ''}
                            <p class="item-price">${formatLkr(item.unitPrice)}</p>
                            <p class="item-qty">Qty: ${item.quantity}</p>
                            ${
                              item.cancellationNote
                                ? `
                            <div class="row-view9" style="margin-top:8px;">
                                <img src="https://media.portal.lk/General/Public/cancel-icon.png" alt="" width="16" height="16" style="flex-shrink:0;display:block;" onerror="this.style.display='none'" />
                                <div style="display:flex;flex-direction:column;gap:2px;">
                                    <span style="font-size:14px;font-weight:600;color:#0b121f;">Item Rejected</span>
                                    <span style="font-size:12px;color:#4b5563;">The item was rejected because the item is out of stock</span>
                                    <span style="font-size:10px;color:#6b7280;">${formatRejectionDate(item.cancelledAt)} at ${formatRejectionTime(item.cancelledAt)}</span>
                                </div>
                            </div>
                            `
                                : ''
                            }
                        </div>
                    </div>
                    `,
                            )
                            .join('')
                        : ''
                    }
                </div>

                <div class="divider"></div>

                <div class="section">
                    <div class="section-title-row">
                        <span class="section-title">Order Summary</span>
                        <span class="badge badge-float">${totalItems} Items</span>
                    </div>
                    <div style="clear: both;"></div>
                    <div class="summary-row">
                        <span class="summary-label">Subtotal</span>
                        <span class="summary-value">${formatLkr(params.order.subtotal)}</span>
                    </div>
                    <div class="summary-row">
                        <span class="summary-label">Shipping Fee</span>
                        <span class="summary-value">${formatLkr(params.order.shippingFee)}</span>
                    </div>
                    <div class="summary-total">
                        <span class="summary-total-label">Total</span>
                        <span class="summary-total-value">${formatLkr(params.order.total)}</span>
                    </div>
                </div>

                <div class="divider"></div>

                <div class="section">
                    <p class="section-title" style="margin: 0 0 4px 0;">Payment Method</p>
                    <p class="info-line">${params.paymentLabel}</p>
                </div>

                <div class="divider"></div>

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
                    <a href="https://www.facebook.com/Portaldotlk" target="_blank"><img src="https://media.portal.lk/General/Public/facebook-02.png" alt="Facebook"></a>
                    <a href="https://www.instagram.com/portaldotlk/" target="_blank"><img src="https://media.portal.lk/General/Public/instagram.png" alt="Instagram"></a>
                    <a href="https://x.com/Portaldotlk" target="_blank"><img src="https://media.portal.lk/General/Public/new-twitter.png" alt="X"></a>
                    <a href="https://www.tiktok.com/@portaldotlk" target="_blank"><img src="https://media.portal.lk/General/Public/tiktok.png" alt="TikTok"></a>
                    <a href="https://www.youtube.com/@Portaldotlk" target="_blank"><img src="https://media.portal.lk/General/Public/youtube.png" alt="YouTube"></a>
                    <a href="https://www.linkedin.com/company/portaldotlk/" target="_blank"><img src="https://media.portal.lk/General/Public/linkedin-01.png" alt="LinkedIn"></a>
                </div>
                <div class="legal-links">
                    <a href="#">Privacy Policy</a>
                    <a href="#">Terms & Conditions</a>
                </div>
                <div class="legal-links">
                    <a href="#">Return & Refund Policy</a>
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

  async sendOrderPartiallyAcceptedWithCancellationsEmail(
    orderId: string,
  ): Promise<void> {
    try {
      if (
        !process.env.ZEPTOMAIL_SMTP_USER ||
        !process.env.ZEPTOMAIL_SMTP_PASS
      ) {
        this.logger.log(
          `[DEV MODE] Order Partially Accepted With Cancellations Email would be sent for order ${orderId}`,
        );
        return;
      }

      const order = await this.prisma.order.findFirst({
        where: {
          OR: [{ id: orderId }, { orderId: orderId }, { orderNumber: orderId }],
        },
        include: {
          purchase: {
            select: {
              purchaseId: true,
              deliveryMode: true,
              paymentMethod: true,
              contactNumber: true,
              deliveryAddress: {
                select: {
                  contactName: true,
                  contactNumber: true,
                  addressLine1: true,
                  addressLine2: true,
                  city: { select: { name: true } },
                  district: { select: { name: true } },
                  province: { select: { name: true } },
                },
              },
              pickupPoint: {
                select: {
                  name: true,
                  address: true,
                  phoneNumbers: true,
                },
              },
              user: { select: { email: true, fullName: true } },
            },
          },
          seller: {
            select: {
              store: { select: { storeName: true, logo: true } },
            },
          },
          items: true,
        },
      });

      if (!order || !order.purchase || !order.purchase.user?.email) {
        this.logger.warn(
          `Cannot send order partially accepted with cancellations email: order or buyer email not found for ${orderId}`,
        );
        return;
      }

      const purchase = order.purchase as any;
      const buyerEmail = purchase.user.email;
      const buyerName = purchase.user.fullName || 'Valued Customer';

      const formattedDate = new Date(order.createdAt).toLocaleDateString(
        'en-US',
        {
          year: 'numeric',
          month: 'long',
          day: 'numeric',
        },
      );
      const formattedTime = new Date(order.createdAt).toLocaleTimeString(
        'en-US',
        {
          hour: 'numeric',
          minute: '2-digit',
        },
      );

      const addressType =
        purchase.deliveryMode === 'HOME_DELIVERY' ? 'Home' : 'Pickup Point';
      const paymentLabel =
        purchase.paymentMethod === 'CASH_ON_DELIVERY'
          ? 'Cash on delivery'
          : 'Card';

      let addressName = buyerName;
      let addressContact = purchase.contactNumber || '';
      let addressText = '';

      if (
        purchase.deliveryMode === 'HOME_DELIVERY' &&
        purchase.deliveryAddress
      ) {
        addressName = purchase.deliveryAddress.contactName;
        addressContact = purchase.deliveryAddress.contactNumber;
        const lines = [
          purchase.deliveryAddress.addressLine1,
          purchase.deliveryAddress.addressLine2,
          purchase.deliveryAddress.city?.name,
          purchase.deliveryAddress.district?.name,
          purchase.deliveryAddress.province?.name,
        ];
        addressText = lines.filter(Boolean).join(', ');
      } else if (purchase.pickupPoint) {
        addressName = purchase.pickupPoint.name;
        addressContact = purchase.pickupPoint.phoneNumbers?.[0] || '';
        addressText = [purchase.pickupPoint.name, purchase.pickupPoint.address]
          .filter(Boolean)
          .join(', ');
      }

      const acceptedItems = (order.items ?? []).filter(
        (i) => i.status === OrderItemStatus.ACCEPTED,
      );
      const cancelledItems = (order.items ?? []).filter(
        (i) => i.status === OrderItemStatus.CANCELLED,
      );
      const rejectedItems = (order.items ?? []).filter(
        (i) => i.status === OrderItemStatus.REJECTED,
      );

      const acceptedItemTotals = acceptedItems.map((item) => ({
        productName: item.productName,
        variantName: item.variantName,
        variantOptions:
          (item.variantOptions as Array<{
            levelName: string;
            value: string;
          }>) ?? null,
        imageUrl: item.imageUrl,
        quantity: item.quantity,
        unitPrice: Number(item.unitPrice),
        subtotal: Number(item.subtotal),
      }));

      const cancelledItemTotals = cancelledItems.map((item) => ({
        productName: item.productName,
        variantName: item.variantName,
        variantOptions:
          (item.variantOptions as Array<{
            levelName: string;
            value: string;
          }>) ?? null,
        imageUrl: item.imageUrl,
        quantity: item.quantity,
        unitPrice: Number(item.unitPrice),
        subtotal: Number(item.subtotal),
        cancellationNote: item.cancellationNote,
        cancelledAt: item.updatedAt,
      }));

      const rejectedItemTotals = rejectedItems.map((item) => ({
        productName: item.productName,
        variantName: item.variantName,
        variantOptions:
          (item.variantOptions as Array<{
            levelName: string;
            value: string;
          }>) ?? null,
        imageUrl: item.imageUrl,
        quantity: item.quantity,
        unitPrice: Number(item.unitPrice),
        subtotal: Number(item.subtotal),
        cancellationNote: item.cancellationNote,
        cancelledAt: item.updatedAt,
      }));

      const subtotal = acceptedItemTotals.reduce(
        (s, i) => s + i.unitPrice * i.quantity,
        0,
      );
      const shippingFee = Number(order.shippingFee);
      const total = subtotal + shippingFee;

      const html = this.buildMixedStatusEmailTemplate({
        buyerName,
        orderId: order.orderId,
        formattedDate,
        formattedTime,
        addressType,
        addressName,
        addressText,
        contactNumber: addressContact,
        paymentLabel,
        order: {
          orderId: order.orderId,
          subtotal,
          shippingFee,
          total,
          seller: order.seller,
          items: acceptedItemTotals,
          cancelledItems: cancelledItemTotals,
          rejectedItems: rejectedItemTotals,
        },
        title:
          'Some Items In Your Order Were Accepted And Others Cancelled Or Rejected',
        messageParts: [
          `Hi ${buyerName},`,
          `The seller has reviewed your order <strong>#${order.orderId}</strong>.`,
          'Some items in your order have been accepted. Other items were either cancelled as requested or rejected because the seller was unable to fulfil them.',
          "The accepted items will continue to be processed. We'll notify you once they're on their way.",
          'Any cancelled or rejected items will not be processed further.',
          'Thank you for choosing Portal.',
        ],
        buttonText: 'Track Order',
      });

      const mailOptions = {
        from: process.env.MAIL_FROM || 'Portal <noreply@portal.lk>',
        to: buyerEmail,
        subject: `Some items in your order ${order.orderId} were accepted and others cancelled or rejected`,
        html,
        text: `Hi ${buyerName}, the seller has reviewed your order ${order.orderId}. Some items were accepted and others were cancelled or rejected. Accepted items will continue to be processed. Thank you for choosing Portal.`,
      };

      this.logger.log(
        `Sending order partially accepted with cancellations email to ${buyerEmail} for order ${orderId}`,
      );
      const info = await this.transporter.sendMail(mailOptions);
      if (info.accepted && info.accepted.length > 0) {
        this.logger.log(
          `Order partially accepted with cancellations email sent successfully to ${buyerEmail}`,
        );
      }
    } catch (error) {
      this.logger.error(
        `Failed to send order partially accepted with cancellations email for ${orderId}:`,
        error.message,
      );
    }
  }

  async sendOrderPartiallyRejectedEmail(orderId: string): Promise<void> {
    try {
      if (
        !process.env.ZEPTOMAIL_SMTP_USER ||
        !process.env.ZEPTOMAIL_SMTP_PASS
      ) {
        this.logger.log(
          `[DEV MODE] Order Partially Rejected Email would be sent for order ${orderId}`,
        );
        return;
      }

      const order = await this.prisma.order.findFirst({
        where: {
          OR: [{ id: orderId }, { orderId: orderId }, { orderNumber: orderId }],
        },
        include: {
          purchase: {
            select: {
              purchaseId: true,
              deliveryMode: true,
              paymentMethod: true,
              contactNumber: true,
              deliveryAddress: {
                select: {
                  contactName: true,
                  contactNumber: true,
                  addressLine1: true,
                  addressLine2: true,
                  city: { select: { name: true } },
                  district: { select: { name: true } },
                  province: { select: { name: true } },
                },
              },
              pickupPoint: {
                select: {
                  name: true,
                  address: true,
                  phoneNumbers: true,
                },
              },
              user: { select: { email: true, fullName: true } },
            },
          },
          seller: {
            select: {
              store: { select: { storeName: true, logo: true } },
            },
          },
          items: true,
        },
      });

      if (!order || !order.purchase || !order.purchase.user?.email) {
        this.logger.warn(
          `Cannot send order partially rejected email: order or buyer email not found for ${orderId}`,
        );
        return;
      }

      const purchase = order.purchase as any;
      const buyerEmail = purchase.user.email;
      const buyerName = purchase.user.fullName || 'Valued Customer';

      const formattedDate = new Date(order.createdAt).toLocaleDateString(
        'en-US',
        {
          year: 'numeric',
          month: 'long',
          day: 'numeric',
        },
      );
      const formattedTime = new Date(order.createdAt).toLocaleTimeString(
        'en-US',
        {
          hour: 'numeric',
          minute: '2-digit',
        },
      );

      const addressType =
        purchase.deliveryMode === 'HOME_DELIVERY' ? 'Home' : 'Pickup Point';
      const paymentLabel =
        purchase.paymentMethod === 'CASH_ON_DELIVERY'
          ? 'Cash on delivery'
          : 'Card';

      let addressName = buyerName;
      let addressContact = purchase.contactNumber || '';
      let addressText = '';

      if (
        purchase.deliveryMode === 'HOME_DELIVERY' &&
        purchase.deliveryAddress
      ) {
        addressName = purchase.deliveryAddress.contactName;
        addressContact = purchase.deliveryAddress.contactNumber;
        const lines = [
          purchase.deliveryAddress.addressLine1,
          purchase.deliveryAddress.addressLine2,
          purchase.deliveryAddress.city?.name,
          purchase.deliveryAddress.district?.name,
          purchase.deliveryAddress.province?.name,
        ];
        addressText = lines.filter(Boolean).join(', ');
      } else if (purchase.pickupPoint) {
        addressName = purchase.pickupPoint.name;
        addressContact = purchase.pickupPoint.phoneNumbers?.[0] || '';
        addressText = [purchase.pickupPoint.name, purchase.pickupPoint.address]
          .filter(Boolean)
          .join(', ');
      }

      const rejectedItems = (order.items ?? []).filter(
        (i) => i.status === OrderItemStatus.REJECTED,
      );

      const rejectedItemTotals = rejectedItems.map((item) => ({
        productName: item.productName,
        variantName: item.variantName,
        variantOptions:
          (item.variantOptions as Array<{
            levelName: string;
            value: string;
          }>) ?? null,
        imageUrl: item.imageUrl,
        quantity: item.quantity,
        unitPrice: Number(item.unitPrice),
        subtotal: Number(item.subtotal),
        cancellationNote: item.cancellationNote,
        cancelledAt: item.updatedAt,
      }));

      const activeItemTotals = (order.items ?? [])
        .filter(
          (i) =>
            i.status !== OrderItemStatus.CANCELLED &&
            i.status !== OrderItemStatus.REJECTED,
        )
        .map((item) => ({
          productName: item.productName,
          variantName: item.variantName,
          variantOptions:
            (item.variantOptions as Array<{
              levelName: string;
              value: string;
            }>) ?? null,
          imageUrl: item.imageUrl,
          quantity: item.quantity,
          unitPrice: Number(item.unitPrice),
          subtotal: Number(item.subtotal),
        }));

      const subtotal = activeItemTotals.reduce(
        (s, i) => s + i.unitPrice * i.quantity,
        0,
      );
      const shippingFee = Number(order.shippingFee);
      const total = subtotal + shippingFee;

      const html = this.buildPartiallyRejectedEmailTemplate({
        buyerName,
        orderId: order.orderId,
        formattedDate,
        formattedTime,
        addressType,
        addressName,
        addressText,
        contactNumber: addressContact,
        paymentLabel,
        order: {
          orderId: order.orderId,
          subtotal,
          shippingFee,
          total,
          seller: order.seller,
          items: activeItemTotals,
          rejectedItems: rejectedItemTotals,
        },
      });

      const mailOptions = {
        from: process.env.MAIL_FROM || 'Portal <noreply@portal.lk>',
        to: buyerEmail,
        subject: `Some items in your order ${order.orderId} have been rejected`,
        html,
        text: `Hi ${buyerName}, unfortunately the seller was unable to accept some items in your order ${order.orderId} and those items have been rejected. Any remaining items will continue to be processed. Thank you for choosing Portal.`,
      };

      this.logger.log(
        `Sending order partially rejected email to ${buyerEmail} for order ${orderId}`,
      );
      const info = await this.transporter.sendMail(mailOptions);
      if (info.accepted && info.accepted.length > 0) {
        this.logger.log(
          `Order partially rejected email sent successfully to ${buyerEmail}`,
        );
      }
    } catch (error) {
      this.logger.error(
        `Failed to send order partially rejected email for ${orderId}:`,
        error.message,
      );
    }
  }

  private buildPartiallyRejectedEmailTemplate(params: {
    buyerName: string;
    orderId: string;
    formattedDate: string;
    formattedTime: string;
    addressType: string;
    addressName: string;
    addressText: string;
    contactNumber: string;
    paymentLabel: string;
    order: {
      orderId: string;
      subtotal: number;
      shippingFee: number;
      total: number;
      seller: { store: { storeName: string; logo: string | null } };
      items: Array<{
        productName: string;
        variantName: string | null;
        variantOptions: Array<{ levelName: string; value: string }> | null;
        imageUrl: string | null;
        quantity: number;
        unitPrice: number;
        subtotal: number;
      }>;
      rejectedItems: Array<{
        productName: string;
        variantName: string | null;
        variantOptions: Array<{ levelName: string; value: string }> | null;
        imageUrl: string | null;
        quantity: number;
        unitPrice: number;
        subtotal: number;
        cancellationNote: string | null;
        cancelledAt: Date;
      }>;
    };
  }): string {
    const formatLkr = (value: number) =>
      'Rs. ' +
      value.toLocaleString('en-LK', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });

    const sellerName = params.order.seller?.store?.storeName ?? '';

    const formatRejectionDate = (date: Date) => {
      const d = new Date(date);
      return d.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      });
    };

    const formatRejectionTime = (date: Date) => {
      const d = new Date(date);
      return d.toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit',
      });
    };

    const totalItems = [
      ...(params.order.items ?? []),
      ...(params.order.rejectedItems ?? []),
    ].reduce((s, i) => s + i.quantity, 0);

    const activeItemsHtml = (params.order.items ?? [])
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

    const rejectedItemsHtml = (params.order.rejectedItems ?? [])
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

        const rejectionHtml = item.cancellationNote
          ? `
                <div class="row-view9" style="margin-top:8px;">
                    <img src="https://media.portal.lk/General/Public/cancel-icon.png" alt="" width="16" height="16" style="flex-shrink:0;display:block;" onerror="this.style.display='none'" />
                    <div style="display:flex;flex-direction:column;gap:2px;">
                        <span style="font-size:14px;font-weight:600;color:#0b121f;">Item Rejected</span>
                        <span style="font-size:12px;color:#4b5563;">The item was rejected because the item is out of stock</span>
                        <span style="font-size:10px;color:#6b7280;">${formatRejectionDate(item.cancelledAt)} at ${formatRejectionTime(item.cancelledAt)}</span>
                    </div>
                </div>
              `
          : '';

        return `
                <div class="order-item${idx < arr.length - 1 ? ' order-item-spaced' : ''}" style="margin-top:16px;">
                    ${image}
                    <div class="item-details">
                        <p class="item-name">${item.productName}</p>
                        ${variantHtml}
                        <p class="item-price">${formatLkr(item.unitPrice)}</p>
                        <p class="item-qty">Qty: ${item.quantity}</p>
                        ${rejectionHtml}
                    </div>
                </div>`;
      })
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
        :root { color-scheme: light dark; supported-color-schemes: light dark; }
        body { margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; background-color: transparent !important; }
        .email-wrapper { background-color: transparent !important; padding: 0; }
        .email-template { width: 100%; max-width: 600px; margin: 0 auto; background-color: transparent !important; padding: 0; border-radius: 12px; border: 0.5px solid #e2e8f0; box-shadow: 0px 1px 2px rgba(0,0,0,0.05); overflow: hidden; }
        .header { background-color: #6b53ff; padding: 16px; text-align: center; border-radius: 12px 12px 0 0; }
        .header img { max-width: 160px; }
        .content-wrapper { padding: 24px 24px 0px 24px; }
        .title { margin: 0 0 24px 0; font-size: 30px; letter-spacing: -0.01em; line-height: 105%; color: #0b121f; font-weight: bold; }
        .text { margin: 0 0 16px 0; font-size: 18px; letter-spacing: 0.01em; line-height: 135%; color: #4b5563; }
        .text strong { color: #0b121f; }
        .btn-container { margin: 0 0 36px 0; }
        .btn { display: inline-block; background-color: #6b53ff; color: #ffffff !important; text-decoration: none; font-size: 16px; font-weight: 600; padding: 12px 28px; border-radius: 8px; }
        .link { color: #6b53ff; text-decoration: none; }
        .divider { height: 1px; background-color: #e2e8f0; margin: 0 0 28px 0; }
        .section { margin: 0 0 28px 0; }
        .section-title-row { margin: 0 0 12px 0; }
        .section-title { font-size: 18px; font-weight: 600; color: #0b121f; letter-spacing: 0.01em; }
        .badge { display: inline-block; margin-left: 8px; background-color: #f5f5f5; border-radius: 999px; padding: 4px 12px; font-size: 13px; font-weight: 500; color: #0b121f; }
        .badge-float { float: right; }
        .info-line { margin: 0 0 6px 0; font-size: 16px; color: #4b5563; line-height: 135%; }
        .info-line:last-child { margin-bottom: 0; }
        .order-item { display: table; width: 100%; }
        .order-item-spaced { margin-bottom: 16px; padding-bottom: 16px; border-bottom: 1px solid #e2e8f0; }
        .item-image { display: table-cell; width: 72px; min-width: 72px; height: 72px; border-radius: 8px; object-fit: cover; vertical-align: top; }
        .item-image-placeholder { background-color: #f5f5f5; }
        .item-details { display: table-cell; vertical-align: top; padding-left: 16px; }
        .item-name { margin: 0 0 6px 0; font-size: 16px; font-weight: 600; color: #0b121f; line-height: 135%; }
        .item-variant { margin: 0 0 2px 0; font-size: 14px; color: #6b7280; line-height: 135%; }
        .item-variant-label { color: #4b5563; font-weight: 500; }
        .item-price { margin: 8px 0 0 0; font-size: 16px; font-weight: 600; color: #6b53ff; }
        .item-qty { margin: 2px 0 0 0; font-size: 14px; color: #6b7280; }
        .summary-row { display: table; width: 100%; margin: 0 0 12px 0; font-size: 16px; color: #0b121f; }
        .summary-row:last-child { margin-bottom: 0; }
        .summary-label { display: table-cell; text-align: left; }
        .summary-value { display: table-cell; text-align: right; }
        .summary-total { display: table; width: 100%; padding-top: 12px; border-top: 1px solid #e2e8f0; }
        .summary-total-label { display: table-cell; text-align: left; font-size: 18px; font-weight: 600; color: #0b121f; }
        .summary-total-value { display: table-cell; text-align: right; font-size: 22px; font-weight: bold; color: #0b121f; }
        .help-row { display: table; width: 100%; }
        .help-text { display: table-cell; vertical-align: middle; }
        .help-btn-cell { display: table-cell; vertical-align: middle; text-align: right; white-space: nowrap; width: 1%; }
        .btn-outline { display: inline-block; border: 1px solid #6b53ff; color: #6b53ff !important; text-decoration: none; font-size: 15px; font-weight: 600; padding: 10px 22px; border-radius: 8px; margin-left: 16px; }
        .signature { margin-top: 4px; }
        .signature-text { margin: 0 0 6px 0; font-size: 18px; letter-spacing: 0.02em; line-height: 130%; color: #4b5563; }
        .signature-name { margin: 0; font-size: 18px; letter-spacing: 0.02em; line-height: 130%; color: #0b121f; font-weight: 500; }
        .footer { text-align: center; padding: 16px 24px 24px 24px; margin-top: 0; }
        .app-title { font-size: 14px; font-weight: 400; color: #0b121f; margin-bottom: 16px; }
        .app-links { text-align: center; margin: 20px 0; white-space: nowrap; }
        .app-links a { display: inline-block; text-decoration: none; margin: 0 8px; }
        .app-links img { max-height: 40px; width: auto; max-width: 42vw; vertical-align: middle; }
        .footer-title { margin: 24px 0 16px 0; font-size: 14px; font-weight: 600; letter-spacing: 0.02em; line-height: 130%; text-transform: capitalize; color: #0b121f; }
        .social-links { text-align: center; margin: 20px 0; }
        .social-links a { text-decoration: none; margin: 0 5px; display: inline-block; }
        .social-links img { width: 24px; height: 24px; vertical-align: middle; transition: opacity 0.2s; }
        .social-links img:hover { opacity: 0.7; }
        .legal-links { margin: 0 0 8px 0; }
        .legal-links a { color: #4b5563; text-decoration: none; font-size: 12px; padding: 0 8px; }
        .copyright { margin: 0; font-size: 14px; letter-spacing: 0.02em; line-height: 130%; text-transform: capitalize; color: #4b5563; background-color: #f5f5f5; width: 100%; padding: 10px 0; text-align: center; border-top: 1px solid #e2e8f0; }

        @media (prefers-color-scheme: dark) {
            .email-template { border-color: #3a3a3c !important; }
            .title { color: #ffffff !important; }
            .text { color: #b4b4b8 !important; }
            .text strong { color: #ffffff !important; }
            .link { color: #8b7cff !important; }
            .divider { background-color: #3a3a3c !important; }
            .section-title { color: #ffffff !important; }
            .badge { background-color: #2c2c2e !important; color: #ffffff !important; }
            .info-line { color: #b4b4b8 !important; }
            .order-item-spaced { border-bottom-color: #3a3a3c !important; }
            .item-image-placeholder { background-color: #2c2c2e !important; }
            .item-name { color: #ffffff !important; }
            .item-variant { color: #9a9aa0 !important; }
            .item-variant-label { color: #b4b4b8 !important; }
            .item-price { color: #8b7cff !important; }
            .item-qty { color: #9a9aa0 !important; }
            .summary-row { color: #ffffff !important; }
            .summary-total { border-top-color: #3a3a3c !important; }
            .summary-total-label, .summary-total-value { color: #ffffff !important; }
            .btn-outline { color: #8b7cff !important; border-color: #8b7cff !important; }
            .signature-text { color: #b4b4b8 !important; }
            .signature-name { color: #ffffff !important; }
            .app-title { color: #ffffff !important; }
            .footer-title { color: #ffffff !important; }
            .legal-links a { color: #b4b4b8 !important; }
            .copyright { color: #b4b4b8 !important; background-color: #2c2c2e !important; border-top-color: #3a3a3c !important; }
        }
    </style>
</head>
<body>
    <div class="email-wrapper">
        <div class="email-template">
            <div class="header">
                <img src="https://media.portal.lk/General/Public/Portal%20Logo%20White%20PNG.png" alt="Portal Logo" style="filter: none; max-width: 160px;">
            </div>

            <div class="content-wrapper">
                <h1 class="title">Some Items In Your Order Have Been Rejected</h1>

                <p class="text">Hi ${params.buyerName},</p>
                <p class="text">Unfortunately, the seller was unable to accept some items in your order <strong>#${params.orderId}</strong>, and those items have been rejected.</p>
                <p class="text">Any remaining items in your order will continue to be processed as usual. We'll keep you updated as they progress.</p>
                <p class="text">We're sorry that some of your items couldn't be completed this time.</p>
                <p class="text">Thank you for choosing Portal.</p>

                <div class="btn-container">
                    <a href="https://portal.lk" class="btn">Track Order</a>
                </div>

                <div class="divider"></div>

                <div class="section" style="background-color:#eff6ff;border-radius:12px;padding:14px;margin-left:16px;margin-right:16px;">
                    <div class="row-view" style="gap:10px;">
                        <img src="https://media.portal.lk/General/Public/info-icon.png" alt="" width="16" height="16" style="flex-shrink:0;" onerror="this.style.display='none'" />
                        <span style="font-size:14px;font-weight:bold;color:#1d4ed8;">Note</span>
                    </div>
                    <p style="font-size:14px;color:#4b5563;line-height:135%;margin:0;">If you paid by card, your refund will be credited to the original payment method within 7 to 14 business days. The exact timing may vary depending on your bank or card issuer.</p>
                </div>

                <div class="divider"></div>

                <div class="section">
                    <div class="section-title-row">
                        <span class="section-title">Delivery Address</span>
                        <span class="badge">${params.addressType}</span>
                    </div>
                    <p class="info-line">${params.addressName}</p>
                    <p class="info-line">${params.contactNumber}</p>
                    <p class="info-line">${params.addressText}</p>
                </div>

                <div class="divider"></div>

                ${
                  sellerName
                    ? `
                <div class="section">
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                        <tr>
                            <td width="20" style="padding-right:8px;vertical-align:middle;">
                                <img src="https://media.portal.lk/General/Public/store-icon.png" alt="" width="20" height="20" style="display:block;" onerror="this.style.display='none'" />
                            </td>
                            <td style="font-size:14px;font-weight:bold;color:#0b121f;">${sellerName}</td>
                        </tr>
                    </table>
                </div>
                `
                    : ''
                }

                <div class="divider"></div>

                <div class="section">
                    ${activeItemsHtml}
                    ${rejectedItemsHtml}
                </div>

                <div class="divider"></div>

                <div class="section">
                    <div class="section-title-row">
                        <span class="section-title">Order Summary</span>
                        <span class="badge badge-float">${totalItems} Items</span>
                    </div>
                    <div style="clear: both;"></div>
                    <div class="summary-row">
                        <span class="summary-label">Subtotal</span>
                        <span class="summary-value">${formatLkr(params.order.subtotal)}</span>
                    </div>
                    <div class="summary-row">
                        <span class="summary-label">Shipping Fee</span>
                        <span class="summary-value">${formatLkr(params.order.shippingFee)}</span>
                    </div>
                    <div class="summary-total">
                        <span class="summary-total-label">Total</span>
                        <span class="summary-total-value">${formatLkr(params.order.total)}</span>
                    </div>
                </div>

                <div class="divider"></div>

                <div class="section">
                    <p class="section-title" style="margin: 0 0 4px 0;">Payment Method</p>
                    <p class="info-line">${params.paymentLabel}</p>
                </div>

                <div class="divider"></div>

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
                    <a href="https://www.facebook.com/Portaldotlk" target="_blank"><img src="https://media.portal.lk/General/Public/facebook-02.png" alt="Facebook"></a>
                    <a href="https://www.instagram.com/portaldotlk/" target="_blank"><img src="https://media.portal.lk/General/Public/instagram.png" alt="Instagram"></a>
                    <a href="https://x.com/Portaldotlk" target="_blank"><img src="https://media.portal.lk/General/Public/new-twitter.png" alt="X"></a>
                    <a href="https://www.tiktok.com/@portaldotlk" target="_blank"><img src="https://media.portal.lk/General/Public/tiktok.png" alt="TikTok"></a>
                    <a href="https://www.youtube.com/@Portaldotlk" target="_blank"><img src="https://media.portal.lk/General/Public/youtube.png" alt="YouTube"></a>
                    <a href="https://www.linkedin.com/company/portaldotlk/" target="_blank"><img src="https://media.portal.lk/General/Public/linkedin-01.png" alt="LinkedIn"></a>
                </div>
                <div class="legal-links">
                    <a href="#">Privacy Policy</a>
                    <a href="#">Terms & Conditions</a>
                </div>
                <div class="legal-links">
                    <a href="#">Return & Refund Policy</a>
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

  private buildMixedStatusEmailTemplate(params: {
    buyerName: string;
    orderId: string;
    formattedDate: string;
    formattedTime: string;
    addressType: string;
    addressName: string;
    addressText: string;
    contactNumber: string;
    paymentLabel: string;
    order: {
      orderId: string;
      subtotal: number;
      shippingFee: number;
      total: number;
      seller: { store: { storeName: string; logo: string | null } };
      items: Array<{
        productName: string;
        variantName: string | null;
        variantOptions: Array<{ levelName: string; value: string }> | null;
        imageUrl: string | null;
        quantity: number;
        unitPrice: number;
        subtotal: number;
      }>;
      cancelledItems?: Array<{
        productName: string;
        variantName: string | null;
        variantOptions: Array<{ levelName: string; value: string }> | null;
        imageUrl: string | null;
        quantity: number;
        unitPrice: number;
        subtotal: number;
        cancellationNote: string | null;
        cancelledAt: Date;
      }>;
      rejectedItems?: Array<{
        productName: string;
        variantName: string | null;
        variantOptions: Array<{ levelName: string; value: string }> | null;
        imageUrl: string | null;
        quantity: number;
        unitPrice: number;
        subtotal: number;
        cancellationNote: string | null;
        cancelledAt: Date;
      }>;
    };
    title: string;
    messageParts: string[];
    buttonText: string;
  }): string {
    const formatLkr = (value: number) =>
      'Rs. ' +
      value.toLocaleString('en-LK', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });

    const sellerName = params.order.seller?.store?.storeName ?? '';

    const formatStatusDate = (date: Date) => {
      const d = new Date(date);
      return d.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      });
    };

    const formatStatusTime = (date: Date) => {
      const d = new Date(date);
      return d.toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit',
      });
    };

    const totalItems = [
      ...(params.order.items ?? []),
      ...(params.order.cancelledItems ?? []),
      ...(params.order.rejectedItems ?? []),
    ].reduce((s, i) => s + i.quantity, 0);

    const acceptedItemsHtml = (params.order.items ?? [])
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

    const cancelledItemsHtml = (params.order.cancelledItems ?? [])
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

        const cancellationHtml = item.cancellationNote
          ? `
                <div class="row-view9" style="margin-top:8px;">
                    <img src="https://media.portal.lk/General/Public/cancel-icon.png" alt="" width="16" height="16" style="flex-shrink:0;display:block;" onerror="this.style.display='none'" />
                    <div style="display:flex;flex-direction:column;gap:2px;">
                        <span style="font-size:14px;font-weight:600;color:#0b121f;">Item Cancelled</span>
                        <span style="font-size:12px;color:#4b5563;">The item was cancelled due to: "${item.cancellationNote}"</span>
                        <span style="font-size:10px;color:#6b7280;">${formatStatusDate(item.cancelledAt)} at ${formatStatusTime(item.cancelledAt)}</span>
                    </div>
                </div>
              `
          : '';

        return `
                <div class="order-item${idx < arr.length - 1 ? ' order-item-spaced' : ''}" style="margin-top:16px;">
                    ${image}
                    <div class="item-details">
                        <p class="item-name">${item.productName}</p>
                        ${variantHtml}
                        <p class="item-price">${formatLkr(item.unitPrice)}</p>
                        <p class="item-qty">Qty: ${item.quantity}</p>
                        ${cancellationHtml}
                    </div>
                </div>`;
      })
      .join('');

    const rejectedItemsHtml = (params.order.rejectedItems ?? [])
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

        const rejectionHtml = item.cancellationNote
          ? `
                <div class="row-view9" style="margin-top:8px;">
                    <img src="https://media.portal.lk/General/Public/cancel-icon.png" alt="" width="16" height="16" style="flex-shrink:0;display:block;" onerror="this.style.display='none'" />
                    <div style="display:flex;flex-direction:column;gap:2px;">
                        <span style="font-size:14px;font-weight:600;color:#0b121f;">Item Rejected</span>
                        <span style="font-size:12px;color:#4b5563;">The item was rejected because the item is out of stock</span>
                        <span style="font-size:10px;color:#6b7280;">${formatStatusDate(item.cancelledAt)} at ${formatStatusTime(item.cancelledAt)}</span>
                    </div>
                </div>
              `
          : '';

        return `
                <div class="order-item${idx < arr.length - 1 ? ' order-item-spaced' : ''}" style="margin-top:16px;">
                    ${image}
                    <div class="item-details">
                        <p class="item-name">${item.productName}</p>
                        ${variantHtml}
                        <p class="item-price">${formatLkr(item.unitPrice)}</p>
                        <p class="item-qty">Qty: ${item.quantity}</p>
                        ${rejectionHtml}
                    </div>
                </div>`;
      })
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
        :root { color-scheme: light dark; supported-color-schemes: light dark; }
        body { margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; background-color: transparent !important; }
        .email-wrapper { background-color: transparent !important; padding: 0; }
        .email-template { width: 100%; max-width: 600px; margin: 0 auto; background-color: transparent !important; padding: 0; border-radius: 12px; border: 0.5px solid #e2e8f0; box-shadow: 0px 1px 2px rgba(0,0,0,0.05); overflow: hidden; }
        .header { background-color: #6b53ff; padding: 16px; text-align: center; border-radius: 12px 12px 0 0; }
        .header img { max-width: 160px; }
        .content-wrapper { padding: 24px 24px 0px 24px; }
        .title { margin: 0 0 24px 0; font-size: 30px; letter-spacing: -0.01em; line-height: 105%; color: #0b121f; font-weight: bold; }
        .text { margin: 0 0 16px 0; font-size: 18px; letter-spacing: 0.01em; line-height: 135%; color: #4b5563; }
        .text strong { color: #0b121f; }
        .btn-container { margin: 0 0 36px 0; }
        .btn { display: inline-block; background-color: #6b53ff; color: #ffffff !important; text-decoration: none; font-size: 16px; font-weight: 600; padding: 12px 28px; border-radius: 8px; }
        .link { color: #6b53ff; text-decoration: none; }
        .divider { height: 1px; background-color: #e2e8f0; margin: 0 0 28px 0; }
        .section { margin: 0 0 28px 0; }
        .section-title-row { margin: 0 0 12px 0; }
        .section-title { font-size: 18px; font-weight: 600; color: #0b121f; letter-spacing: 0.01em; }
        .badge { display: inline-block; margin-left: 8px; background-color: #f5f5f5; border-radius: 999px; padding: 4px 12px; font-size: 13px; font-weight: 500; color: #0b121f; }
        .badge-float { float: right; }
        .info-line { margin: 0 0 6px 0; font-size: 16px; color: #4b5563; line-height: 135%; }
        .info-line:last-child { margin-bottom: 0; }
        .order-item { display: table; width: 100%; }
        .order-item-spaced { margin-bottom: 16px; padding-bottom: 16px; border-bottom: 1px solid #e2e8f0; }
        .item-image { display: table-cell; width: 72px; min-width: 72px; height: 72px; border-radius: 8px; object-fit: cover; vertical-align: top; }
        .item-image-placeholder { background-color: #f5f5f5; }
        .item-details { display: table-cell; vertical-align: top; padding-left: 16px; }
        .item-name { margin: 0 0 6px 0; font-size: 16px; font-weight: 600; color: #0b121f; line-height: 135%; }
        .item-variant { margin: 0 0 2px 0; font-size: 14px; color: #6b7280; line-height: 135%; }
        .item-variant-label { color: #4b5563; font-weight: 500; }
        .item-price { margin: 8px 0 0 0; font-size: 16px; font-weight: 600; color: #6b53ff; }
        .item-qty { margin: 2px 0 0 0; font-size: 14px; color: #6b7280; }
        .summary-row { display: table; width: 100%; margin: 0 0 12px 0; font-size: 16px; color: #0b121f; }
        .summary-row:last-child { margin-bottom: 0; }
        .summary-label { display: table-cell; text-align: left; }
        .summary-value { display: table-cell; text-align: right; }
        .summary-total { display: table; width: 100%; padding-top: 12px; border-top: 1px solid #e2e8f0; }
        .summary-total-label { display: table-cell; text-align: left; font-size: 18px; font-weight: 600; color: #0b121f; }
        .summary-total-value { display: table-cell; text-align: right; font-size: 22px; font-weight: bold; color: #0b121f; }
        .help-row { display: table; width: 100%; }
        .help-text { display: table-cell; vertical-align: middle; }
        .help-btn-cell { display: table-cell; vertical-align: middle; text-align: right; white-space: nowrap; width: 1%; }
        .btn-outline { display: inline-block; border: 1px solid #6b53ff; color: #6b53ff !important; text-decoration: none; font-size: 15px; font-weight: 600; padding: 10px 22px; border-radius: 8px; margin-left: 16px; }
        .signature { margin-top: 4px; }
        .signature-text { margin: 0 0 6px 0; font-size: 18px; letter-spacing: 0.02em; line-height: 130%; color: #4b5563; }
        .signature-name { margin: 0; font-size: 18px; letter-spacing: 0.02em; line-height: 130%; color: #0b121f; font-weight: 500; }
        .footer { text-align: center; padding: 16px 24px 24px 24px; margin-top: 0; }
        .app-title { font-size: 14px; font-weight: 400; color: #0b121f; margin-bottom: 16px; }
        .app-links { text-align: center; margin: 20px 0; white-space: nowrap; }
        .app-links a { display: inline-block; text-decoration: none; margin: 0 8px; }
        .app-links img { max-height: 40px; width: auto; max-width: 42vw; vertical-align: middle; }
        .footer-title { margin: 24px 0 16px 0; font-size: 14px; font-weight: 600; letter-spacing: 0.02em; line-height: 130%; text-transform: capitalize; color: #0b121f; }
        .social-links { text-align: center; margin: 20px 0; }
        .social-links a { text-decoration: none; margin: 0 5px; display: inline-block; }
        .social-links img { width: 24px; height: 24px; vertical-align: middle; transition: opacity 0.2s; }
        .social-links img:hover { opacity: 0.7; }
        .legal-links { margin: 0 0 8px 0; }
        .legal-links a { color: #4b5563; text-decoration: none; font-size: 12px; padding: 0 8px; }
        .copyright { margin: 0; font-size: 14px; letter-spacing: 0.02em; line-height: 130%; text-transform: capitalize; color: #4b5563; background-color: #f5f5f5; width: 100%; padding: 10px 0; text-align: center; border-top: 1px solid #e2e8f0; }

        @media (prefers-color-scheme: dark) {
            .email-template { border-color: #3a3a3c !important; }
            .title { color: #ffffff !important; }
            .text { color: #b4b4b8 !important; }
            .text strong { color: #ffffff !important; }
            .link { color: #8b7cff !important; }
            .divider { background-color: #3a3a3c !important; }
            .section-title { color: #ffffff !important; }
            .badge { background-color: #2c2c2e !important; color: #ffffff !important; }
            .info-line { color: #b4b4b8 !important; }
            .order-item-spaced { border-bottom-color: #3a3a3c !important; }
            .item-image-placeholder { background-color: #2c2c2e !important; }
            .item-name { color: #ffffff !important; }
            .item-variant { color: #9a9aa0 !important; }
            .item-variant-label { color: #b4b4b8 !important; }
            .item-price { color: #8b7cff !important; }
            .item-qty { color: #9a9aa0 !important; }
            .summary-row { color: #ffffff !important; }
            .summary-total { border-top-color: #3a3a3c !important; }
            .summary-total-label, .summary-total-value { color: #ffffff !important; }
            .btn-outline { color: #8b7cff !important; border-color: #8b7cff !important; }
            .signature-text { color: #b4b4b8 !important; }
            .signature-name { color: #ffffff !important; }
            .app-title { color: #ffffff !important; }
            .footer-title { color: #ffffff !important; }
            .legal-links a { color: #b4b4b8 !important; }
            .copyright { color: #b4b4b8 !important; background-color: #2c2c2e !important; border-top-color: #3a3a3c !important; }
        }
    </style>
</head>
<body>
    <div class="email-wrapper">
        <div class="email-template">
            <div class="header">
                <img src="https://media.portal.lk/General/Public/Portal%20Logo%20White%20PNG.png" alt="Portal Logo" style="filter: none; max-width: 160px;">
            </div>

            <div class="content-wrapper">
                <h1 class="title">${params.title}</h1>

                ${params.messageParts.map((p) => `<p class="text">${p}</p>`).join('')}

                <div class="btn-container">
                    <a href="https://portal.lk" class="btn">${params.buttonText}</a>
                </div>

                <div class="divider"></div>

                <div class="section" style="background-color:#eff6ff;border-radius:12px;padding:14px;margin-left:16px;margin-right:16px;">
                    <div class="row-view" style="gap:10px;">
                        <img src="https://media.portal.lk/General/Public/info-icon.png" alt="" width="16" height="16" style="flex-shrink:0;" onerror="this.style.display='none'" />
                        <span style="font-size:14px;font-weight:bold;color:#1d4ed8;">Note</span>
                    </div>
                    <p style="font-size:14px;color:#4b5563;line-height:135%;margin:0;">If you paid by card, your refund will be credited to the original payment method within 7 to 14 business days. The exact timing may vary depending on your bank or card issuer.</p>
                </div>

                <div class="divider"></div>

                <div class="section">
                    <div class="section-title-row">
                        <span class="section-title">Delivery Address</span>
                        <span class="badge">${params.addressType}</span>
                    </div>
                    <p class="info-line">${params.addressName}</p>
                    <p class="info-line">${params.contactNumber}</p>
                    <p class="info-line">${params.addressText}</p>
                </div>

                <div class="divider"></div>

                ${
                  sellerName
                    ? `
                <div class="section">
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                        <tr>
                            <td width="20" style="padding-right:8px;vertical-align:middle;">
                                <img src="https://media.portal.lk/General/Public/store-icon.png" alt="" width="20" height="20" style="display:block;" onerror="this.style.display='none'" />
                            </td>
                            <td style="font-size:14px;font-weight:bold;color:#0b121f;">${sellerName}</td>
                        </tr>
                    </table>
                </div>
                `
                    : ''
                }

                <div class="divider"></div>

                <div class="section">
                    ${acceptedItemsHtml}
                    ${cancelledItemsHtml}
                    ${rejectedItemsHtml}
                </div>

                <div class="divider"></div>

                <div class="section">
                    <div class="section-title-row">
                        <span class="section-title">Order Summary</span>
                        <span class="badge badge-float">${totalItems} Items</span>
                    </div>
                    <div style="clear: both;"></div>
                    <div class="summary-row">
                        <span class="summary-label">Subtotal</span>
                        <span class="summary-value">${formatLkr(params.order.subtotal)}</span>
                    </div>
                    <div class="summary-row">
                        <span class="summary-label">Shipping Fee</span>
                        <span class="summary-value">${formatLkr(params.order.shippingFee)}</span>
                    </div>
                    <div class="summary-total">
                        <span class="summary-total-label">Total</span>
                        <span class="summary-total-value">${formatLkr(params.order.total)}</span>
                    </div>
                </div>

                <div class="divider"></div>

                <div class="section">
                    <p class="section-title" style="margin: 0 0 4px 0;">Payment Method</p>
                    <p class="info-line">${params.paymentLabel}</p>
                </div>

                <div class="divider"></div>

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
                    <a href="https://www.facebook.com/Portaldotlk" target="_blank"><img src="https://media.portal.lk/General/Public/facebook-02.png" alt="Facebook"></a>
                    <a href="https://www.instagram.com/portaldotlk/" target="_blank"><img src="https://media.portal.lk/General/Public/instagram.png" alt="Instagram"></a>
                    <a href="https://x.com/Portaldotlk" target="_blank"><img src="https://media.portal.lk/General/Public/new-twitter.png" alt="X"></a>
                    <a href="https://www.tiktok.com/@portaldotlk" target="_blank"><img src="https://media.portal.lk/General/Public/tiktok.png" alt="TikTok"></a>
                    <a href="https://www.youtube.com/@Portaldotlk" target="_blank"><img src="https://media.portal.lk/General/Public/youtube.png" alt="YouTube"></a>
                    <a href="https://www.linkedin.com/company/portaldotlk/" target="_blank"><img src="https://media.portal.lk/General/Public/linkedin-01.png" alt="LinkedIn"></a>
                </div>
                <div class="legal-links">
                    <a href="#">Privacy Policy</a>
                    <a href="#">Terms & Conditions</a>
                </div>
                <div class="legal-links">
                    <a href="#">Return & Refund Policy</a>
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

  async sendOrderRejectedEmail(orderId: string): Promise<void> {
    try {
      if (
        !process.env.ZEPTOMAIL_SMTP_USER ||
        !process.env.ZEPTOMAIL_SMTP_PASS
      ) {
        this.logger.log(
          `[DEV MODE] Order Rejected Email would be sent for order ${orderId}`,
        );
        return;
      }

      const order = await this.prisma.order.findFirst({
        where: {
          OR: [{ id: orderId }, { orderId: orderId }, { orderNumber: orderId }],
        },
        include: {
          purchase: {
            select: {
              purchaseId: true,
              deliveryMode: true,
              paymentMethod: true,
              contactNumber: true,
              deliveryAddress: {
                select: {
                  contactName: true,
                  contactNumber: true,
                  addressLine1: true,
                  addressLine2: true,
                  city: { select: { name: true } },
                  district: { select: { name: true } },
                  province: { select: { name: true } },
                },
              },
              pickupPoint: {
                select: {
                  name: true,
                  address: true,
                  phoneNumbers: true,
                },
              },
              user: { select: { email: true, fullName: true } },
            },
          },
          seller: {
            select: {
              store: { select: { storeName: true, logo: true } },
            },
          },
          items: true,
        },
      });

      if (!order || !order.purchase || !order.purchase.user?.email) {
        this.logger.warn(
          `Cannot send order rejected email: order or buyer email not found for ${orderId}`,
        );
        return;
      }

      const purchase = order.purchase as any;
      const buyerEmail = purchase.user.email;
      const buyerName = purchase.user.fullName || 'Valued Customer';

      const formattedDate = new Date(order.createdAt).toLocaleDateString(
        'en-US',
        {
          year: 'numeric',
          month: 'long',
          day: 'numeric',
        },
      );
      const formattedTime = new Date(order.createdAt).toLocaleTimeString(
        'en-US',
        {
          hour: 'numeric',
          minute: '2-digit',
        },
      );

      const addressType =
        purchase.deliveryMode === 'HOME_DELIVERY' ? 'Home' : 'Pickup Point';
      const paymentLabel =
        purchase.paymentMethod === 'CASH_ON_DELIVERY'
          ? 'Cash on delivery'
          : 'Card';

      let addressName = buyerName;
      let addressContact = purchase.contactNumber || '';
      let addressText = '';

      if (
        purchase.deliveryMode === 'HOME_DELIVERY' &&
        purchase.deliveryAddress
      ) {
        addressName = purchase.deliveryAddress.contactName;
        addressContact = purchase.deliveryAddress.contactNumber;
        const lines = [
          purchase.deliveryAddress.addressLine1,
          purchase.deliveryAddress.addressLine2,
          purchase.deliveryAddress.city?.name,
          purchase.deliveryAddress.district?.name,
          purchase.deliveryAddress.province?.name,
        ];
        addressText = lines.filter(Boolean).join(', ');
      } else if (purchase.pickupPoint) {
        addressName = purchase.pickupPoint.name;
        addressContact = purchase.pickupPoint.phoneNumbers?.[0] || '';
        addressText = [purchase.pickupPoint.name, purchase.pickupPoint.address]
          .filter(Boolean)
          .join(', ');
      }

      const rejectedItems = (order.items ?? []).map((item) => ({
        productName: item.productName,
        variantName: item.variantName,
        variantOptions:
          (item.variantOptions as Array<{
            levelName: string;
            value: string;
          }>) ?? null,
        imageUrl: item.imageUrl,
        quantity: item.quantity,
        unitPrice: Number(item.unitPrice),
        subtotal: Number(item.subtotal),
        cancellationNote: item.cancellationNote,
        cancelledAt: item.updatedAt,
      }));

      const subtotal = rejectedItems.reduce(
        (s, i) => s + i.unitPrice * i.quantity,
        0,
      );
      const shippingFee = Number(order.shippingFee);
      const total = subtotal + shippingFee;

      const html = this.buildRejectedOrderEmailTemplate({
        buyerName,
        orderId: order.orderId,
        formattedDate,
        formattedTime,
        addressType,
        addressName,
        addressText,
        contactNumber: addressContact,
        paymentLabel,
        order: {
          orderId: order.orderId,
          subtotal,
          shippingFee,
          total,
          seller: order.seller,
          items: rejectedItems,
        },
        title: 'Your Order Has Been Rejected',
        messageParts: [
          `Hi ${buyerName},`,
          `Unfortunately, the seller was unable to accept your order <strong>#${order.orderId}</strong>, and the order has been rejected.`,
          'The order will not be processed further.',
          "We're sorry that your order couldn't be completed this time.",
          'Thank you for choosing Portal.',
        ],
        buttonText: 'Track Order',
      });

      const mailOptions = {
        from: process.env.MAIL_FROM || 'Portal <noreply@portal.lk>',
        to: buyerEmail,
        subject: `Your order ${order.orderId} has been rejected`,
        html,
        text: `Hi ${buyerName}, unfortunately the seller was unable to accept your order ${order.orderId} and it has been rejected. The order will not be processed further. Thank you for choosing Portal.`,
      };

      this.logger.log(
        `Sending order rejected email to ${buyerEmail} for order ${orderId}`,
      );
      const info = await this.transporter.sendMail(mailOptions);
      if (info.accepted && info.accepted.length > 0) {
        this.logger.log(
          `Order rejected email sent successfully to ${buyerEmail}`,
        );
      }
    } catch (error) {
      this.logger.error(
        `Failed to send order rejected email for ${orderId}:`,
        error.message,
      );
    }
  }

  private buildRejectedOrderEmailTemplate(params: {
    buyerName: string;
    orderId: string;
    formattedDate: string;
    formattedTime: string;
    addressType: string;
    addressName: string;
    addressText: string;
    contactNumber: string;
    paymentLabel: string;
    order: {
      orderId: string;
      subtotal: number;
      shippingFee: number;
      total: number;
      seller: { store: { storeName: string; logo: string | null } };
      items: Array<{
        productName: string;
        variantName: string | null;
        variantOptions: Array<{ levelName: string; value: string }> | null;
        imageUrl: string | null;
        quantity: number;
        unitPrice: number;
        subtotal: number;
        cancellationNote: string | null;
        cancelledAt: Date;
      }>;
    };
    title: string;
    messageParts: string[];
    buttonText: string;
  }): string {
    const formatLkr = (value: number) =>
      'Rs. ' +
      value.toLocaleString('en-LK', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });

    const sellerName = params.order.seller?.store?.storeName ?? '';

    const formatRejectionDate = (date: Date) => {
      const d = new Date(date);
      return d.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      });
    };

    const formatRejectionTime = (date: Date) => {
      const d = new Date(date);
      return d.toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit',
      });
    };

    const totalItems = (params.order.items ?? []).reduce(
      (s, i) => s + i.quantity,
      0,
    );

    const rejectedItemsHtml = (params.order.items ?? [])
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

        const rejectionHtml = item.cancellationNote
          ? `
                <div class="row-view9" style="margin-top:8px;">
                    <img src="https://media.portal.lk/General/Public/cancel-icon.png" alt="" width="16" height="16" style="flex-shrink:0;display:block;" onerror="this.style.display='none'" />
                    <div style="display:flex;flex-direction:column;gap:2px;">
                        <span style="font-size:14px;font-weight:600;color:#0b121f;">Item Rejected</span>
                        <span style="font-size:12px;color:#4b5563;">The item was rejected because the item is out of stock</span>
                        <span style="font-size:10px;color:#6b7280;">${formatRejectionDate(item.cancelledAt)} at ${formatRejectionTime(item.cancelledAt)}</span>
                    </div>
                </div>
              `
          : '';

        return `
                <div class="order-item${idx < arr.length - 1 ? ' order-item-spaced' : ''}">
                    ${image}
                    <div class="item-details">
                        <p class="item-name">${item.productName}</p>
                        ${variantHtml}
                        <p class="item-price">${formatLkr(item.unitPrice)}</p>
                        <p class="item-qty">Qty: ${item.quantity}</p>
                        ${rejectionHtml}
                    </div>
                </div>`;
      })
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
        :root { color-scheme: light dark; supported-color-schemes: light dark; }
        body { margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; background-color: transparent !important; }
        .email-wrapper { background-color: transparent !important; padding: 0; }
        .email-template { width: 100%; max-width: 600px; margin: 0 auto; background-color: transparent !important; padding: 0; border-radius: 12px; border: 0.5px solid #e2e8f0; box-shadow: 0px 1px 2px rgba(0,0,0,0.05); overflow: hidden; }
        .header { background-color: #6b53ff; padding: 16px; text-align: center; border-radius: 12px 12px 0 0; }
        .header img { max-width: 160px; }
        .content-wrapper { padding: 24px 24px 0px 24px; }
        .title { margin: 0 0 24px 0; font-size: 30px; letter-spacing: -0.01em; line-height: 105%; color: #0b121f; font-weight: bold; }
        .text { margin: 0 0 16px 0; font-size: 18px; letter-spacing: 0.01em; line-height: 135%; color: #4b5563; }
        .text strong { color: #0b121f; }
        .btn-container { margin: 0 0 36px 0; }
        .btn { display: inline-block; background-color: #6b53ff; color: #ffffff !important; text-decoration: none; font-size: 16px; font-weight: 600; padding: 12px 28px; border-radius: 8px; }
        .link { color: #6b53ff; text-decoration: none; }
        .divider { height: 1px; background-color: #e2e8f0; margin: 0 0 28px 0; }
        .section { margin: 0 0 28px 0; }
        .section-title-row { margin: 0 0 12px 0; }
        .section-title { font-size: 18px; font-weight: 600; color: #0b121f; letter-spacing: 0.01em; }
        .badge { display: inline-block; margin-left: 8px; background-color: #f5f5f5; border-radius: 999px; padding: 4px 12px; font-size: 13px; font-weight: 500; color: #0b121f; }
        .badge-float { float: right; }
        .info-line { margin: 0 0 6px 0; font-size: 16px; color: #4b5563; line-height: 135%; }
        .info-line:last-child { margin-bottom: 0; }
        .order-item { display: table; width: 100%; }
        .order-item-spaced { margin-bottom: 16px; padding-bottom: 16px; border-bottom: 1px solid #e2e8f0; }
        .item-image { display: table-cell; width: 72px; min-width: 72px; height: 72px; border-radius: 8px; object-fit: cover; vertical-align: top; }
        .item-image-placeholder { background-color: #f5f5f5; }
        .item-details { display: table-cell; vertical-align: top; padding-left: 16px; }
        .item-name { margin: 0 0 6px 0; font-size: 16px; font-weight: 600; color: #0b121f; line-height: 135%; }
        .item-variant { margin: 0 0 2px 0; font-size: 14px; color: #6b7280; line-height: 135%; }
        .item-variant-label { color: #4b5563; font-weight: 500; }
        .item-price { margin: 8px 0 0 0; font-size: 16px; font-weight: 600; color: #6b53ff; }
        .item-qty { margin: 2px 0 0 0; font-size: 14px; color: #6b7280; }
        .summary-row { display: table; width: 100%; margin: 0 0 12px 0; font-size: 16px; color: #0b121f; }
        .summary-row:last-child { margin-bottom: 0; }
        .summary-label { display: table-cell; text-align: left; }
        .summary-value { display: table-cell; text-align: right; }
        .summary-total { display: table; width: 100%; padding-top: 12px; border-top: 1px solid #e2e8f0; }
        .summary-total-label { display: table-cell; text-align: left; font-size: 18px; font-weight: 600; color: #0b121f; }
        .summary-total-value { display: table-cell; text-align: right; font-size: 22px; font-weight: bold; color: #0b121f; }
        .help-row { display: table; width: 100%; }
        .help-text { display: table-cell; vertical-align: middle; }
        .help-btn-cell { display: table-cell; vertical-align: middle; text-align: right; white-space: nowrap; width: 1%; }
        .btn-outline { display: inline-block; border: 1px solid #6b53ff; color: #6b53ff !important; text-decoration: none; font-size: 15px; font-weight: 600; padding: 10px 22px; border-radius: 8px; margin-left: 16px; }
        .signature { margin-top: 4px; }
        .signature-text { margin: 0 0 6px 0; font-size: 18px; letter-spacing: 0.02em; line-height: 130%; color: #4b5563; }
        .signature-name { margin: 0; font-size: 18px; letter-spacing: 0.02em; line-height: 130%; color: #0b121f; font-weight: 500; }
        .footer { text-align: center; padding: 16px 24px 24px 24px; margin-top: 0; }
        .app-title { font-size: 14px; font-weight: 400; color: #0b121f; margin-bottom: 16px; }
        .app-links { text-align: center; margin: 20px 0; white-space: nowrap; }
        .app-links a { display: inline-block; text-decoration: none; margin: 0 8px; }
        .app-links img { max-height: 40px; width: auto; max-width: 42vw; vertical-align: middle; }
        .footer-title { margin: 24px 0 16px 0; font-size: 14px; font-weight: 600; letter-spacing: 0.02em; line-height: 130%; text-transform: capitalize; color: #0b121f; }
        .social-links { text-align: center; margin: 20px 0; }
        .social-links a { text-decoration: none; margin: 0 5px; display: inline-block; }
        .social-links img { width: 24px; height: 24px; vertical-align: middle; transition: opacity 0.2s; }
        .social-links img:hover { opacity: 0.7; }
        .legal-links { margin: 0 0 8px 0; }
        .legal-links a { color: #4b5563; text-decoration: none; font-size: 12px; padding: 0 8px; }
        .copyright { margin: 0; font-size: 14px; letter-spacing: 0.02em; line-height: 130%; text-transform: capitalize; color: #4b5563; background-color: #f5f5f5; width: 100%; padding: 10px 0; text-align: center; border-top: 1px solid #e2e8f0; }

        @media (prefers-color-scheme: dark) {
            .email-template { border-color: #3a3a3c !important; }
            .title { color: #ffffff !important; }
            .text { color: #b4b4b8 !important; }
            .text strong { color: #ffffff !important; }
            .link { color: #8b7cff !important; }
            .divider { background-color: #3a3a3c !important; }
            .section-title { color: #ffffff !important; }
            .badge { background-color: #2c2c2e !important; color: #ffffff !important; }
            .info-line { color: #b4b4b8 !important; }
            .order-item-spaced { border-bottom-color: #3a3a3c !important; }
            .item-image-placeholder { background-color: #2c2c2e !important; }
            .item-name { color: #ffffff !important; }
            .item-variant { color: #9a9aa0 !important; }
            .item-variant-label { color: #b4b4b8 !important; }
            .item-price { color: #8b7cff !important; }
            .item-qty { color: #9a9aa0 !important; }
            .summary-row { color: #ffffff !important; }
            .summary-total { border-top-color: #3a3a3c !important; }
            .summary-total-label, .summary-total-value { color: #ffffff !important; }
            .btn-outline { color: #8b7cff !important; border-color: #8b7cff !important; }
            .signature-text { color: #b4b4b8 !important; }
            .signature-name { color: #ffffff !important; }
            .app-title { color: #ffffff !important; }
            .footer-title { color: #ffffff !important; }
            .legal-links a { color: #b4b4b8 !important; }
            .copyright { color: #b4b4b8 !important; background-color: #2c2c2e !important; border-top-color: #3a3a3c !important; }
        }
    </style>
</head>
<body>
    <div class="email-wrapper">
        <div class="email-template">
            <div class="header">
                <img src="https://media.portal.lk/General/Public/Portal%20Logo%20White%20PNG.png" alt="Portal Logo" style="filter: none; max-width: 160px;">
            </div>

            <div class="content-wrapper">
                <h1 class="title">${params.title}</h1>

                ${params.messageParts.map((p) => `<p class="text">${p}</p>`).join('')}

                <div class="btn-container">
                    <a href="https://portal.lk" class="btn">${params.buttonText}</a>
                </div>

                <div class="divider"></div>

                <div class="section" style="background-color:#eff6ff;border-radius:12px;padding:14px;margin-left:16px;margin-right:16px;">
                    <div class="row-view" style="gap:10px;">
                        <img src="https://media.portal.lk/General/Public/info-icon.png" alt="" width="16" height="16" style="flex-shrink:0;" onerror="this.style.display='none'" />
                        <span style="font-size:14px;font-weight:bold;color:#1d4ed8;">Note</span>
                    </div>
                    <p style="font-size:14px;color:#4b5563;line-height:135%;margin:0;">If you paid by card, your refund will be credited to the original payment method within 7 to 14 business days. The exact timing may vary depending on your bank or card issuer.</p>
                </div>

                <div class="divider"></div>

                <div class="section">
                    <div class="section-title-row">
                        <span class="section-title">Delivery Address</span>
                        <span class="badge">${params.addressType}</span>
                    </div>
                    <p class="info-line">${params.addressName}</p>
                    <p class="info-line">${params.contactNumber}</p>
                    <p class="info-line">${params.addressText}</p>
                </div>

                <div class="divider"></div>

                ${
                  sellerName
                    ? `
                <div class="section">
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                        <tr>
                            <td width="20" style="padding-right:8px;vertical-align:middle;">
                                <img src="https://media.portal.lk/General/Public/store-icon.png" alt="" width="20" height="20" style="display:block;" onerror="this.style.display='none'" />
                            </td>
                            <td style="font-size:14px;font-weight:bold;color:#0b121f;">${sellerName}</td>
                        </tr>
                    </table>
                </div>
                `
                    : ''
                }

                <div class="divider"></div>

                <div class="section">
                    ${params.order.items
                      .map(
                        (item, idx, arr) => `
                    <div class="order-item${idx < arr.length - 1 ? ' order-item-spaced' : ''}">
                        ${item.imageUrl ? `<img src="${item.imageUrl}" alt="${item.productName}" class="item-image">` : `<div class="item-image item-image-placeholder"></div>`}
                        <div class="item-details">
                            <p class="item-name">${item.productName}</p>
                            ${item.variantOptions && item.variantOptions.length > 0 ? item.variantOptions.map((opt) => `<p class="item-variant"><span class="item-variant-label">${opt.levelName}:</span> ${opt.value}</p>`).join('') : item.variantName ? `<p class="item-variant">${item.variantName}</p>` : ''}
                            <p class="item-price">${formatLkr(item.unitPrice)}</p>
                            <p class="item-qty">Qty: ${item.quantity}</p>
                            ${
                              item.cancellationNote
                                ? `
                            <div class="row-view9" style="margin-top:8px;">
                                <img src="https://media.portal.lk/General/Public/cancel-icon.png" alt="" width="16" height="16" style="flex-shrink:0;display:block;" onerror="this.style.display='none'" />
                                <div style="display:flex;flex-direction:column;gap:2px;">
                                    <span style="font-size:14px;font-weight:600;color:#0b121f;">Item Rejected</span>
                                    <span style="font-size:12px;color:#4b5563;">The item was rejected because the item is out of stock</span>
                                    <span style="font-size:10px;color:#6b7280;">${formatRejectionDate(item.cancelledAt)} at ${formatRejectionTime(item.cancelledAt)}</span>
                                </div>
                            </div>
                            `
                                : ''
                            }
                        </div>
                    </div>
                    `,
                      )
                      .join('')}
                </div>

                <div class="divider"></div>

                <div class="section">
                    <div class="section-title-row">
                        <span class="section-title">Order Summary</span>
                        <span class="badge badge-float">${totalItems} Items</span>
                    </div>
                    <div style="clear: both;"></div>
                    <div class="summary-row">
                        <span class="summary-label">Subtotal</span>
                        <span class="summary-value">${formatLkr(params.order.subtotal)}</span>
                    </div>
                    <div class="summary-row">
                        <span class="summary-label">Shipping Fee</span>
                        <span class="summary-value">${formatLkr(params.order.shippingFee)}</span>
                    </div>
                    <div class="summary-total">
                        <span class="summary-total-label">Total</span>
                        <span class="summary-total-value">${formatLkr(params.order.total)}</span>
                    </div>
                </div>

                <div class="divider"></div>

                <div class="section">
                    <p class="section-title" style="margin: 0 0 4px 0;">Payment Method</p>
                    <p class="info-line">${params.paymentLabel}</p>
                </div>

                <div class="divider"></div>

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
                    <a href="https://www.facebook.com/Portaldotlk" target="_blank"><img src="https://media.portal.lk/General/Public/facebook-02.png" alt="Facebook"></a>
                    <a href="https://www.instagram.com/portaldotlk/" target="_blank"><img src="https://media.portal.lk/General/Public/instagram.png" alt="Instagram"></a>
                    <a href="https://x.com/Portaldotlk" target="_blank"><img src="https://media.portal.lk/General/Public/new-twitter.png" alt="X"></a>
                    <a href="https://www.tiktok.com/@portaldotlk" target="_blank"><img src="https://media.portal.lk/General/Public/tiktok.png" alt="TikTok"></a>
                    <a href="https://www.youtube.com/@Portaldotlk" target="_blank"><img src="https://media.portal.lk/General/Public/youtube.png" alt="YouTube"></a>
                    <a href="https://www.linkedin.com/company/portaldotlk/" target="_blank"><img src="https://media.portal.lk/General/Public/linkedin-01.png" alt="LinkedIn"></a>
                </div>
                <div class="legal-links">
                    <a href="#">Privacy Policy</a>
                    <a href="#">Terms & Conditions</a>
                </div>
                <div class="legal-links">
                    <a href="#">Return & Refund Policy</a>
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

  async sendOrderExpiredEmail(orderId: string): Promise<void> {
    try {
      if (
        !process.env.ZEPTOMAIL_SMTP_USER ||
        !process.env.ZEPTOMAIL_SMTP_PASS
      ) {
        this.logger.log(
          `[DEV MODE] Order Expired Email would be sent for order ${orderId}`,
        );
        return;
      }

      const order = await this.prisma.order.findFirst({
        where: {
          OR: [{ id: orderId }, { orderId: orderId }, { orderNumber: orderId }],
        },
        include: {
          purchase: {
            select: {
              purchaseId: true,
              deliveryMode: true,
              paymentMethod: true,
              contactNumber: true,
              deliveryAddress: {
                select: {
                  contactName: true,
                  contactNumber: true,
                  addressLine1: true,
                  addressLine2: true,
                  city: { select: { name: true } },
                  district: { select: { name: true } },
                  province: { select: { name: true } },
                },
              },
              pickupPoint: {
                select: {
                  name: true,
                  address: true,
                  phoneNumbers: true,
                },
              },
              user: { select: { email: true, fullName: true } },
            },
          },
          seller: {
            select: {
              store: { select: { storeName: true, logo: true } },
            },
          },
          items: true,
        },
      });

      if (!order || !order.purchase || !order.purchase.user?.email) {
        this.logger.warn(
          `Cannot send order expired email: order or buyer email not found for ${orderId}`,
        );
        return;
      }

      const purchase = order.purchase as any;
      const buyerEmail = purchase.user.email;
      const buyerName = purchase.user.fullName || 'Valued Customer';

      const formattedDate = new Date(order.createdAt).toLocaleDateString(
        'en-US',
        {
          year: 'numeric',
          month: 'long',
          day: 'numeric',
        },
      );
      const formattedTime = new Date(order.createdAt).toLocaleTimeString(
        'en-US',
        {
          hour: 'numeric',
          minute: '2-digit',
        },
      );

      const addressType =
        purchase.deliveryMode === 'HOME_DELIVERY' ? 'Home' : 'Pickup Point';
      const paymentLabel =
        purchase.paymentMethod === 'CASH_ON_DELIVERY'
          ? 'Cash on delivery'
          : 'Card';

      let addressName = buyerName;
      let addressContact = purchase.contactNumber || '';
      let addressText = '';

      if (
        purchase.deliveryMode === 'HOME_DELIVERY' &&
        purchase.deliveryAddress
      ) {
        addressName = purchase.deliveryAddress.contactName;
        addressContact = purchase.deliveryAddress.contactNumber;
        const lines = [
          purchase.deliveryAddress.addressLine1,
          purchase.deliveryAddress.addressLine2,
          purchase.deliveryAddress.city?.name,
          purchase.deliveryAddress.district?.name,
          purchase.deliveryAddress.province?.name,
        ];
        addressText = lines.filter(Boolean).join(', ');
      } else if (purchase.pickupPoint) {
        addressName = purchase.pickupPoint.name;
        addressContact = purchase.pickupPoint.phoneNumbers?.[0] || '';
        addressText = [purchase.pickupPoint.name, purchase.pickupPoint.address]
          .filter(Boolean)
          .join(', ');
      }

      const itemTotals = (order.items ?? []).map((item) => ({
        productName: item.productName,
        variantName: item.variantName,
        variantOptions:
          (item.variantOptions as Array<{
            levelName: string;
            value: string;
          }>) ?? null,
        imageUrl: item.imageUrl,
        quantity: item.quantity,
        unitPrice: Number(item.unitPrice),
        subtotal: Number(item.subtotal),
      }));

      const subtotal = itemTotals.reduce(
        (s, i) => s + i.unitPrice * i.quantity,
        0,
      );
      const shippingFee = Number(order.shippingFee);
      const total = subtotal + shippingFee;

      const html = this.buildExpiredOrderEmailTemplate({
        buyerName,
        orderId: order.orderId,
        formattedDate,
        formattedTime,
        addressType,
        addressName,
        addressText,
        contactNumber: addressContact,
        paymentLabel,
        order: {
          orderId: order.orderId,
          subtotal,
          shippingFee,
          total,
          seller: order.seller,
          items: itemTotals,
        },
      });

      const mailOptions = {
        from: process.env.MAIL_FROM || 'Portal <noreply@portal.lk>',
        to: buyerEmail,
        subject: `Your order ${order.orderId} has expired`,
        html,
        text: `Hi ${buyerName}, unfortunately your order ${order.orderId} was not accepted by the seller within the required time, so it has now expired. You don't need to take any further action. We're sorry we couldn't complete your order this time. Thank you for choosing Portal.`,
      };

      this.logger.log(
        `Sending order expired email to ${buyerEmail} for order ${orderId}`,
      );
      const info = await this.transporter.sendMail(mailOptions);
      if (info.accepted && info.accepted.length > 0) {
        this.logger.log(
          `Order expired email sent successfully to ${buyerEmail}`,
        );
      }
    } catch (error) {
      this.logger.error(
        `Failed to send order expired email for ${orderId}:`,
        error.message,
      );
    }
  }

  private buildExpiredOrderEmailTemplate(params: {
    buyerName: string;
    orderId: string;
    formattedDate: string;
    formattedTime: string;
    addressType: string;
    addressName: string;
    addressText: string;
    contactNumber: string;
    paymentLabel: string;
    order: {
      orderId: string;
      subtotal: number;
      shippingFee: number;
      total: number;
      seller: { store: { storeName: string; logo: string | null } };
      items: Array<{
        productName: string;
        variantName: string | null;
        variantOptions: Array<{ levelName: string; value: string }> | null;
        imageUrl: string | null;
        quantity: number;
        unitPrice: number;
        subtotal: number;
      }>;
    };
  }): string {
    const formatLkr = (value: number) =>
      'Rs. ' +
      value.toLocaleString('en-LK', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });

    const sellerName = params.order.seller?.store?.storeName ?? '';

    const totalItems = (params.order.items ?? []).reduce(
      (s, i) => s + i.quantity,
      0,
    );

    const itemsHtml = (params.order.items ?? [])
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

    return `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="color-scheme" content="light dark">
    <meta name="supported-color-schemes" content="light dark">
    <style>
        :root { color-scheme: light dark; supported-color-schemes: light dark; }
        body { margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; background-color: transparent !important; }
        .email-wrapper { background-color: transparent !important; padding: 0; }
        .email-template { width: 100%; max-width: 600px; margin: 0 auto; background-color: transparent !important; padding: 0; border-radius: 12px; border: 0.5px solid #e2e8f0; box-shadow: 0px 1px 2px rgba(0,0,0,0.05); overflow: hidden; }
        .header { background-color: #6b53ff; padding: 16px; text-align: center; border-radius: 12px 12px 0 0; }
        .header img { max-width: 160px; }
        .content-wrapper { padding: 24px 24px 0px 24px; }
        .title { margin: 0 0 24px 0; font-size: 30px; letter-spacing: -0.01em; line-height: 105%; color: #0b121f; font-weight: bold; }
        .text { margin: 0 0 16px 0; font-size: 18px; letter-spacing: 0.01em; line-height: 135%; color: #4b5563; }
        .text strong { color: #0b121f; }
        .btn-container { margin: 0 0 36px 0; }
        .btn { display: inline-block; background-color: #6b53ff; color: #ffffff !important; text-decoration: none; font-size: 16px; font-weight: 600; padding: 12px 28px; border-radius: 8px; }
        .link { color: #6b53ff; text-decoration: none; }
        .divider { height: 1px; background-color: #e2e8f0; margin: 0 0 28px 0; }
        .section { margin: 0 0 28px 0; }
        .section-title-row { margin: 0 0 12px 0; }
        .section-title { font-size: 18px; font-weight: 600; color: #0b121f; letter-spacing: 0.01em; }
        .badge { display: inline-block; margin-left: 8px; background-color: #f5f5f5; border-radius: 999px; padding: 4px 12px; font-size: 13px; font-weight: 500; color: #0b121f; }
        .badge-float { float: right; }
        .info-line { margin: 0 0 6px 0; font-size: 16px; color: #4b5563; line-height: 135%; }
        .info-line:last-child { margin-bottom: 0; }
        .order-item { display: table; width: 100%; }
        .order-item-spaced { margin-bottom: 16px; padding-bottom: 16px; border-bottom: 1px solid #e2e8f0; }
        .item-image { display: table-cell; width: 72px; min-width: 72px; height: 72px; border-radius: 8px; object-fit: cover; vertical-align: top; }
        .item-image-placeholder { background-color: #f5f5f5; }
        .item-details { display: table-cell; vertical-align: top; padding-left: 16px; }
        .item-name { margin: 0 0 6px 0; font-size: 16px; font-weight: 600; color: #0b121f; line-height: 135%; }
        .item-variant { margin: 0 0 2px 0; font-size: 14px; color: #6b7280; line-height: 135%; }
        .item-variant-label { color: #4b5563; font-weight: 500; }
        .item-price { margin: 8px 0 0 0; font-size: 16px; font-weight: 600; color: #6b53ff; }
        .item-qty { margin: 2px 0 0 0; font-size: 14px; color: #6b7280; }
        .summary-row { display: table; width: 100%; margin: 0 0 12px 0; font-size: 16px; color: #0b121f; }
        .summary-row:last-child { margin-bottom: 0; }
        .summary-label { display: table-cell; text-align: left; }
        .summary-value { display: table-cell; text-align: right; }
        .summary-total { display: table; width: 100%; padding-top: 12px; border-top: 1px solid #e2e8f0; }
        .summary-total-label { display: table-cell; text-align: left; font-size: 18px; font-weight: 600; color: #0b121f; }
        .summary-total-value { display: table-cell; text-align: right; font-size: 22px; font-weight: bold; color: #0b121f; }
        .help-row { display: table; width: 100%; }
        .help-text { display: table-cell; vertical-align: middle; }
        .help-btn-cell { display: table-cell; vertical-align: middle; text-align: right; white-space: nowrap; width: 1%; }
        .btn-outline { display: inline-block; border: 1px solid #6b53ff; color: #6b53ff !important; text-decoration: none; font-size: 15px; font-weight: 600; padding: 10px 22px; border-radius: 8px; margin-left: 16px; }
        .signature { margin-top: 4px; }
        .signature-text { margin: 0 0 6px 0; font-size: 18px; letter-spacing: 0.02em; line-height: 130%; color: #4b5563; }
        .signature-name { margin: 0; font-size: 18px; letter-spacing: 0.02em; line-height: 130%; color: #0b121f; font-weight: 500; }
        .footer { text-align: center; padding: 16px 24px 24px 24px; margin-top: 0; }
        .app-title { font-size: 14px; font-weight: 400; color: #0b121f; margin-bottom: 16px; }
        .app-links { text-align: center; margin: 20px 0; white-space: nowrap; }
        .app-links a { display: inline-block; text-decoration: none; margin: 0 8px; }
        .app-links img { max-height: 40px; width: auto; max-width: 42vw; vertical-align: middle; }
        .footer-title { margin: 24px 0 16px 0; font-size: 14px; font-weight: 600; letter-spacing: 0.02em; line-height: 130%; text-transform: capitalize; color: #0b121f; }
        .social-links { text-align: center; margin: 20px 0; }
        .social-links a { text-decoration: none; margin: 0 5px; display: inline-block; }
        .social-links img { width: 24px; height: 24px; vertical-align: middle; transition: opacity 0.2s; }
        .social-links img:hover { opacity: 0.7; }
        .legal-links { margin: 0 0 8px 0; }
        .legal-links a { color: #4b5563; text-decoration: none; font-size: 12px; padding: 0 8px; }
        .copyright { margin: 0; font-size: 14px; letter-spacing: 0.02em; line-height: 130%; text-transform: capitalize; color: #4b5563; background-color: #f5f5f5; width: 100%; padding: 10px 0; text-align: center; border-top: 1px solid #e2e8f0; }

        @media (prefers-color-scheme: dark) {
            .email-template { border-color: #3a3a3c !important; }
            .title { color: #ffffff !important; }
            .text { color: #b4b4b8 !important; }
            .text strong { color: #ffffff !important; }
            .link { color: #8b7cff !important; }
            .divider { background-color: #3a3a3c !important; }
            .section-title { color: #ffffff !important; }
            .badge { background-color: #2c2c2e !important; color: #ffffff !important; }
            .info-line { color: #b4b4b8 !important; }
            .order-item-spaced { border-bottom-color: #3a3a3c !important; }
            .item-image-placeholder { background-color: #2c2c2e !important; }
            .item-name { color: #ffffff !important; }
            .item-variant { color: #9a9aa0 !important; }
            .item-variant-label { color: #b4b4b8 !important; }
            .item-price { color: #8b7cff !important; }
            .item-qty { color: #9a9aa0 !important; }
            .summary-row { color: #ffffff !important; }
            .summary-total { border-top-color: #3a3a3c !important; }
            .summary-total-label, .summary-total-value { color: #ffffff !important; }
            .btn-outline { color: #8b7cff !important; border-color: #8b7cff !important; }
            .signature-text { color: #b4b4b8 !important; }
            .signature-name { color: #ffffff !important; }
            .app-title { color: #ffffff !important; }
            .footer-title { color: #ffffff !important; }
            .legal-links a { color: #b4b4b8 !important; }
            .copyright { color: #b4b4b8 !important; background-color: #2c2c2e !important; border-top-color: #3a3a3c !important; }
        }
    </style>
</head>
<body>
    <div class="email-wrapper">
        <div class="email-template">
            <div class="header">
                <img src="https://media.portal.lk/General/Public/Portal%20Logo%20White%20PNG.png" alt="Portal Logo" style="filter: none; max-width: 160px;">
            </div>

            <div class="content-wrapper">
                <h1 class="title">Your order has expired</h1>

                <p class="text">Hi ${params.buyerName},</p>
                <p class="text">Unfortunately, your order <strong>#${params.orderId}</strong> was not accepted by the seller within the required time, so it has now expired.</p>
                <p class="text">This can happen when the seller is unable to confirm the order in time.</p>
                <p class="text">You don't need to take any further action for this order.</p>
                <p class="text">We're sorry we couldn't complete your order this time.</p>
                <p class="text">Thank you for choosing Portal.</p>

                <div class="btn-container">
                    <a href="https://portal.lk" class="btn">Track Order</a>
                </div>

                <div class="divider"></div>

                <div class="section" style="background-color:#eff6ff;border-radius:12px;padding:14px;margin-left:16px;margin-right:16px;">
                    <div class="row-view" style="gap:10px;">
                        <img src="https://media.portal.lk/General/Public/info-icon.png" alt="" width="16" height="16" style="flex-shrink:0;" onerror="this.style.display='none'" />
                        <span style="font-size:14px;font-weight:bold;color:#1d4ed8;">Note</span>
                    </div>
                    <p style="font-size:14px;color:#4b5563;line-height:135%;margin:0;">If you paid by card, your refund will be credited to the original payment method within 7 to 14 business days. The exact timing may vary depending on your bank or card issuer.</p>
                </div>

                <div class="divider"></div>

                <div class="section">
                    <div class="section-title-row">
                        <span class="section-title">Delivery Address</span>
                        <span class="badge">${params.addressType}</span>
                    </div>
                    <p class="info-line">${params.addressName}</p>
                    <p class="info-line">${params.contactNumber}</p>
                    <p class="info-line">${params.addressText}</p>
                </div>

                <div class="divider"></div>

                ${
                  sellerName
                    ? `
                <div class="section">
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                        <tr>
                            <td width="20" style="padding-right:8px;vertical-align:middle;">
                                <img src="https://media.portal.lk/General/Public/store-icon.png" alt="" width="20" height="20" style="display:block;" onerror="this.style.display='none'" />
                            </td>
                            <td style="font-size:14px;font-weight:bold;color:#0b121f;">${sellerName}</td>
                        </tr>
                    </table>
                </div>
                `
                    : ''
                }

                <div class="divider"></div>

                <div class="section">
                    ${itemsHtml}
                </div>

                <div class="divider"></div>

                <div class="section">
                    <div class="section-title-row">
                        <span class="section-title">Order Summary</span>
                        <span class="badge badge-float">${totalItems} Items</span>
                    </div>
                    <div style="clear: both;"></div>
                    <div class="summary-row">
                        <span class="summary-label">Subtotal</span>
                        <span class="summary-value">${formatLkr(params.order.subtotal)}</span>
                    </div>
                    <div class="summary-row">
                        <span class="summary-label">Shipping Fee</span>
                        <span class="summary-value">${formatLkr(params.order.shippingFee)}</span>
                    </div>
                    <div class="summary-total">
                        <span class="summary-total-label">Total</span>
                        <span class="summary-total-value">${formatLkr(params.order.total)}</span>
                    </div>
                </div>

                <div class="divider"></div>

                <div class="section">
                    <p class="section-title" style="margin: 0 0 4px 0;">Payment Method</p>
                    <p class="info-line">${params.paymentLabel}</p>
                </div>

                <div class="divider"></div>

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
                    <a href="https://www.facebook.com/Portaldotlk" target="_blank"><img src="https://media.portal.lk/General/Public/facebook-02.png" alt="Facebook"></a>
                    <a href="https://www.instagram.com/portaldotlk/" target="_blank"><img src="https://media.portal.lk/General/Public/instagram.png" alt="Instagram"></a>
                    <a href="https://x.com/Portaldotlk" target="_blank"><img src="https://media.portal.lk/General/Public/new-twitter.png" alt="X"></a>
                    <a href="https://www.tiktok.com/@portaldotlk" target="_blank"><img src="https://media.portal.lk/General/Public/tiktok.png" alt="TikTok"></a>
                    <a href="https://www.youtube.com/@Portaldotlk" target="_blank"><img src="https://media.portal.lk/General/Public/youtube.png" alt="YouTube"></a>
                    <a href="https://www.linkedin.com/company/portaldotlk/" target="_blank"><img src="https://media.portal.lk/General/Public/linkedin-01.png" alt="LinkedIn"></a>
                </div>
                <div class="legal-links">
                    <a href="#">Privacy Policy</a>
                    <a href="#">Terms & Conditions</a>
                </div>
                <div class="legal-links">
                    <a href="#">Return & Refund Policy</a>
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

  async sendOrderExpiredForProcessingEmail(orderId: string): Promise<void> {
    try {
      if (
        !process.env.ZEPTOMAIL_SMTP_USER ||
        !process.env.ZEPTOMAIL_SMTP_PASS
      ) {
        this.logger.log(
          `[DEV MODE] Order Expired (Processing) Email would be sent for order ${orderId}`,
        );
        return;
      }

      const order = await this.prisma.order.findFirst({
        where: {
          OR: [{ id: orderId }, { orderId: orderId }, { orderNumber: orderId }],
        },
        include: {
          purchase: {
            select: {
              purchaseId: true,
              deliveryMode: true,
              paymentMethod: true,
              contactNumber: true,
              deliveryAddress: {
                select: {
                  contactName: true,
                  contactNumber: true,
                  addressLine1: true,
                  addressLine2: true,
                  city: { select: { name: true } },
                  district: { select: { name: true } },
                  province: { select: { name: true } },
                },
              },
              pickupPoint: {
                select: {
                  name: true,
                  address: true,
                  phoneNumbers: true,
                },
              },
              user: { select: { email: true, fullName: true } },
            },
          },
          seller: {
            select: {
              store: { select: { storeName: true, logo: true } },
            },
          },
          items: true,
        },
      });

      if (!order || !order.purchase || !order.purchase.user?.email) {
        this.logger.warn(
          `Cannot send order expired (processing) email: order or buyer email not found for ${orderId}`,
        );
        return;
      }

      const purchase = order.purchase as any;
      const buyerEmail = purchase.user.email;
      const buyerName = purchase.user.fullName || 'Valued Customer';

      const formattedDate = new Date(order.createdAt).toLocaleDateString(
        'en-US',
        {
          year: 'numeric',
          month: 'long',
          day: 'numeric',
        },
      );
      const formattedTime = new Date(order.createdAt).toLocaleTimeString(
        'en-US',
        {
          hour: 'numeric',
          minute: '2-digit',
        },
      );

      const addressType =
        purchase.deliveryMode === 'HOME_DELIVERY' ? 'Home' : 'Pickup Point';
      const paymentLabel =
        purchase.paymentMethod === 'CASH_ON_DELIVERY'
          ? 'Cash on delivery'
          : 'Card';

      let addressName = buyerName;
      let addressContact = purchase.contactNumber || '';
      let addressText = '';

      if (
        purchase.deliveryMode === 'HOME_DELIVERY' &&
        purchase.deliveryAddress
      ) {
        addressName = purchase.deliveryAddress.contactName;
        addressContact = purchase.deliveryAddress.contactNumber;
        const lines = [
          purchase.deliveryAddress.addressLine1,
          purchase.deliveryAddress.addressLine2,
          purchase.deliveryAddress.city?.name,
          purchase.deliveryAddress.district?.name,
          purchase.deliveryAddress.province?.name,
        ];
        addressText = lines.filter(Boolean).join(', ');
      } else if (purchase.pickupPoint) {
        addressName = purchase.pickupPoint.name;
        addressContact = purchase.pickupPoint.phoneNumbers?.[0] || '';
        addressText = [purchase.pickupPoint.name, purchase.pickupPoint.address]
          .filter(Boolean)
          .join(', ');
      }

      const itemTotals = (order.items ?? []).map((item) => ({
        productName: item.productName,
        variantName: item.variantName,
        variantOptions:
          (item.variantOptions as Array<{
            levelName: string;
            value: string;
          }>) ?? null,
        imageUrl: item.imageUrl,
        quantity: item.quantity,
        unitPrice: Number(item.unitPrice),
        subtotal: Number(item.subtotal),
      }));

      const subtotal = itemTotals.reduce(
        (s, i) => s + i.unitPrice * i.quantity,
        0,
      );
      const shippingFee = Number(order.shippingFee);
      const total = subtotal + shippingFee;

      const html = this.buildExpiredForProcessingEmailTemplate({
        buyerName,
        orderId: order.orderId,
        formattedDate,
        formattedTime,
        addressType,
        addressName,
        addressText,
        contactNumber: addressContact,
        paymentLabel,
        order: {
          orderId: order.orderId,
          subtotal,
          shippingFee,
          total,
          seller: order.seller,
          items: itemTotals,
        },
      });

      const mailOptions = {
        from: process.env.MAIL_FROM || 'Portal <noreply@portal.lk>',
        to: buyerEmail,
        subject: `Your order ${order.orderId} has expired`,
        html,
        text: `Hi ${buyerName}, unfortunately your order ${order.orderId} was not shipped within the required time, so it has now expired. You don't need to take any further action. We're sorry your order couldn't be completed this time. Thank you for choosing Portal.`,
      };

      this.logger.log(
        `Sending order expired (processing) email to ${buyerEmail} for order ${orderId}`,
      );
      const info = await this.transporter.sendMail(mailOptions);
      if (info.accepted && info.accepted.length > 0) {
        this.logger.log(
          `Order expired (processing) email sent successfully to ${buyerEmail}`,
        );
      }
    } catch (error) {
      this.logger.error(
        `Failed to send order expired (processing) email for ${orderId}:`,
        error.message,
      );
    }
  }

  private buildExpiredForProcessingEmailTemplate(params: {
    buyerName: string;
    orderId: string;
    formattedDate: string;
    formattedTime: string;
    addressType: string;
    addressName: string;
    addressText: string;
    contactNumber: string;
    paymentLabel: string;
    order: {
      orderId: string;
      subtotal: number;
      shippingFee: number;
      total: number;
      seller: { store: { storeName: string; logo: string | null } };
      items: Array<{
        productName: string;
        variantName: string | null;
        variantOptions: Array<{ levelName: string; value: string }> | null;
        imageUrl: string | null;
        quantity: number;
        unitPrice: number;
        subtotal: number;
      }>;
    };
  }): string {
    const formatLkr = (value: number) =>
      'Rs. ' +
      value.toLocaleString('en-LK', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });

    const sellerName = params.order.seller?.store?.storeName ?? '';

    const totalItems = (params.order.items ?? []).reduce(
      (s, i) => s + i.quantity,
      0,
    );

    const itemsHtml = (params.order.items ?? [])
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

    return `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="color-scheme" content="light dark">
    <meta name="supported-color-schemes" content="light dark">
    <style>
        :root { color-scheme: light dark; supported-color-schemes: light dark; }
        body { margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; background-color: transparent !important; }
        .email-wrapper { background-color: transparent !important; padding: 0; }
        .email-template { width: 100%; max-width: 600px; margin: 0 auto; background-color: transparent !important; padding: 0; border-radius: 12px; border: 0.5px solid #e2e8f0; box-shadow: 0px 1px 2px rgba(0,0,0,0.05); overflow: hidden; }
        .header { background-color: #6b53ff; padding: 16px; text-align: center; border-radius: 12px 12px 0 0; }
        .header img { max-width: 160px; }
        .content-wrapper { padding: 24px 24px 0px 24px; }
        .title { margin: 0 0 24px 0; font-size: 30px; letter-spacing: -0.01em; line-height: 105%; color: #0b121f; font-weight: bold; }
        .text { margin: 0 0 16px 0; font-size: 18px; letter-spacing: 0.01em; line-height: 135%; color: #4b5563; }
        .text strong { color: #0b121f; }
        .view { align-self: stretch; display: flex; align-items: center; background: #6B53FF; border-radius: 8px; border: none; padding: 8px 49px; text-align: left; margin: 0 0 36px 0; }
        .btn { display: inline-block; background-color: #6b53ff; color: #ffffff !important; text-decoration: none; font-size: 16px; font-weight: 600; padding: 8px 0; border-radius: 8px; border: none; }
        .link { color: #6b53ff; text-decoration: none; }
        .divider { height: 1px; background-color: #e2e8f0; margin: 0 0 28px 0; }
        .section { margin: 0 0 28px 0; }
        .section-title-row { margin: 0 0 12px 0; }
        .section-title { font-size: 18px; font-weight: 600; color: #0b121f; letter-spacing: 0.01em; }
        .badge { display: inline-block; margin-left: 8px; background-color: #f5f5f5; border-radius: 999px; padding: 4px 12px; font-size: 13px; font-weight: 500; color: #0b121f; }
        .badge-float { float: right; }
        .info-line { margin: 0 0 6px 0; font-size: 16px; color: #4b5563; line-height: 135%; }
        .info-line:last-child { margin-bottom: 0; }
        .order-item { display: table; width: 100%; }
        .order-item-spaced { margin-bottom: 16px; padding-bottom: 16px; border-bottom: 1px solid #e2e8f0; }
        .item-image { display: table-cell; width: 72px; min-width: 72px; height: 72px; border-radius: 8px; object-fit: cover; vertical-align: top; }
        .item-image-placeholder { background-color: #f5f5f5; }
        .item-details { display: table-cell; vertical-align: top; padding-left: 16px; }
        .item-name { margin: 0 0 6px 0; font-size: 16px; font-weight: 600; color: #0b121f; line-height: 135%; }
        .item-variant { margin: 0 0 2px 0; font-size: 14px; color: #6b7280; line-height: 135%; }
        .item-variant-label { color: #4b5563; font-weight: 500; }
        .item-price { margin: 8px 0 0 0; font-size: 16px; font-weight: 600; color: #6b53ff; }
        .item-qty { margin: 2px 0 0 0; font-size: 14px; color: #6b7280; }
        .summary-row { display: table; width: 100%; margin: 0 0 12px 0; font-size: 16px; color: #0b121f; }
        .summary-row:last-child { margin-bottom: 0; }
        .summary-label { display: table-cell; text-align: left; }
        .summary-value { display: table-cell; text-align: right; }
        .summary-total { display: table; width: 100%; padding-top: 12px; border-top: 1px solid #e2e8f0; }
        .summary-total-label { display: table-cell; text-align: left; font-size: 18px; font-weight: 600; color: #0b121f; }
        .summary-total-value { display: table-cell; text-align: right; font-size: 22px; font-weight: bold; color: #0b121f; }
        .help-row { display: table; width: 100%; }
        .help-text { display: table-cell; vertical-align: middle; }
        .help-btn-cell { display: table-cell; vertical-align: middle; text-align: right; white-space: nowrap; width: 1%; }
        .btn-outline { display: inline-block; border: 1px solid #6b53ff; color: #6b53ff !important; text-decoration: none; font-size: 15px; font-weight: 600; padding: 10px 22px; border-radius: 8px; margin-left: 16px; }
        .signature { margin-top: 4px; }
        .signature-text { margin: 0 0 6px 0; font-size: 18px; letter-spacing: 0.02em; line-height: 130%; color: #4b5563; }
        .signature-name { margin: 0; font-size: 18px; letter-spacing: 0.02em; line-height: 130%; color: #0b121f; font-weight: 500; }
        .footer { text-align: center; padding: 16px 24px 24px 24px; margin-top: 0; }
        .app-title { font-size: 14px; font-weight: 400; color: #0b121f; margin-bottom: 16px; }
        .app-links { text-align: center; margin: 20px 0; white-space: nowrap; }
        .app-links a { display: inline-block; text-decoration: none; margin: 0 8px; }
        .app-links img { max-height: 40px; width: auto; max-width: 42vw; vertical-align: middle; }
        .footer-title { margin: 24px 0 16px 0; font-size: 14px; font-weight: 600; letter-spacing: 0.02em; line-height: 130%; text-transform: capitalize; color: #0b121f; }
        .social-links { text-align: center; margin: 20px 0; }
        .social-links a { text-decoration: none; margin: 0 5px; display: inline-block; }
        .social-links img { width: 24px; height: 24px; vertical-align: middle; transition: opacity 0.2s; }
        .social-links img:hover { opacity: 0.7; }
        .legal-links { margin: 0 0 8px 0; }
        .legal-links a { color: #4b5563; text-decoration: none; font-size: 12px; padding: 0 8px; }
        .copyright { margin: 0; font-size: 14px; letter-spacing: 0.02em; line-height: 130%; text-transform: capitalize; color: #4b5563; background-color: #f5f5f5; width: 100%; padding: 10px 0; text-align: center; border-top: 1px solid #e2e8f0; }

        @media (prefers-color-scheme: dark) {
            .email-template { border-color: #3a3a3c !important; }
            .title { color: #ffffff !important; }
            .text { color: #b4b4b8 !important; }
            .text strong { color: #ffffff !important; }
            .link { color: #8b7cff !important; }
            .divider { background-color: #3a3a3c !important; }
            .section-title { color: #ffffff !important; }
            .badge { background-color: #2c2c2e !important; color: #ffffff !important; }
            .info-line { color: #b4b4b8 !important; }
            .order-item-spaced { border-bottom-color: #3a3a3c !important; }
            .item-image-placeholder { background-color: #2c2c2e !important; }
            .item-name { color: #ffffff !important; }
            .item-variant { color: #9a9aa0 !important; }
            .item-variant-label { color: #b4b4b8 !important; }
            .item-price { color: #8b7cff !important; }
            .item-qty { color: #9a9aa0 !important; }
            .summary-row { color: #ffffff !important; }
            .summary-total { border-top-color: #3a3a3c !important; }
            .summary-total-label, .summary-total-value { color: #ffffff !important; }
            .btn-outline { color: #8b7cff !important; border-color: #8b7cff !important; }
            .signature-text { color: #b4b4b8 !important; }
            .signature-name { color: #ffffff !important; }
            .app-title { color: #ffffff !important; }
            .footer-title { color: #ffffff !important; }
            .legal-links a { color: #b4b4b8 !important; }
            .copyright { color: #b4b4b8 !important; background-color: #2c2c2e !important; border-top-color: #3a3a3c !important; }
        }
    </style>
</head>
<body>
    <div class="email-wrapper">
        <div class="email-template">
            <div class="header">
                <img src="https://media.portal.lk/General/Public/Portal%20Logo%20White%20PNG.png" alt="Portal Logo" style="filter: none; max-width: 160px;">
            </div>

            <div class="content-wrapper">
                <h1 class="title">Your order has expired</h1>

                <p class="text">Hi ${params.buyerName},</p>
                <p class="text">Unfortunately, your order <strong>#${params.orderId}</strong> was not shipped within the required time, so it has now expired.</p>
                <p class="text">This can happen when the seller is unable to dispatch the order in time.</p>
                <p class="text">You don't need to take any further action for this order.</p>
                <p class="text">We're sorry your order couldn't be completed this time.</p>
                <p class="text">Thank you for choosing Portal.</p>

                <div class="view">
                    <a href="https://portal.lk" class="btn">Track Order</a>
                </div>

                <div class="divider"></div>

                <div class="section" style="background-color:#eff6ff;border-radius:12px;padding:14px;margin-left:16px;margin-right:16px;">
                    <div class="row-view" style="gap:10px;">
                        <img src="https://media.portal.lk/General/Public/info-icon.png" alt="" width="16" height="16" style="flex-shrink:0;" onerror="this.style.display='none'" />
                        <span style="font-size:14px;font-weight:bold;color:#1d4ed8;">Note</span>
                    </div>
                    <p style="font-size:14px;color:#4b5563;line-height:135%;margin:0;">If you paid by card, your refund will be credited to the original payment method within 7 to 14 business days. The exact timing may vary depending on your bank or card issuer.</p>
                </div>

                <div class="divider"></div>

                <div class="section">
                    <div class="section-title-row">
                        <span class="section-title">Delivery Address</span>
                        <span class="badge">${params.addressType}</span>
                    </div>
                    <p class="info-line">${params.addressName}</p>
                    <p class="info-line">${params.contactNumber}</p>
                    <p class="info-line">${params.addressText}</p>
                </div>

                <div class="divider"></div>

                ${
                  sellerName
                    ? `
                <div class="section">
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                        <tr>
                            <td width="20" style="padding-right:8px;vertical-align:middle;">
                                <img src="https://media.portal.lk/General/Public/store-icon.png" alt="" width="20" height="20" style="display:block;" onerror="this.style.display='none'" />
                            </td>
                            <td style="font-size:14px;font-weight:bold;color:#0b121f;">${sellerName}</td>
                        </tr>
                    </table>
                </div>
                `
                    : ''
                }

                <div class="divider"></div>

                <div class="section">
                    ${itemsHtml}
                </div>

                <div class="divider"></div>

                <div class="section">
                    <div class="section-title-row">
                        <span class="section-title">Order Summary</span>
                        <span class="badge badge-float">${totalItems} Items</span>
                    </div>
                    <div style="clear: both;"></div>
                    <div class="summary-row">
                        <span class="summary-label">Subtotal</span>
                        <span class="summary-value">${formatLkr(params.order.subtotal)}</span>
                    </div>
                    <div class="summary-row">
                        <span class="summary-label">Shipping Fee</span>
                        <span class="summary-value">${formatLkr(params.order.shippingFee)}</span>
                    </div>
                    <div class="summary-total">
                        <span class="summary-total-label">Total</span>
                        <span class="summary-total-value">${formatLkr(params.order.total)}</span>
                    </div>
                </div>

                <div class="divider"></div>

                <div class="section">
                    <p class="section-title" style="margin: 0 0 4px 0;">Payment Method</p>
                    <p class="info-line">${params.paymentLabel}</p>
                </div>

                <div class="divider"></div>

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
                    <a href="https://www.facebook.com/Portaldotlk" target="_blank"><img src="https://media.portal.lk/General/Public/facebook-02.png" alt="Facebook"></a>
                    <a href="https://www.instagram.com/portaldotlk/" target="_blank"><img src="https://media.portal.lk/General/Public/instagram.png" alt="Instagram"></a>
                    <a href="https://x.com/Portaldotlk" target="_blank"><img src="https://media.portal.lk/General/Public/new-twitter.png" alt="X"></a>
                    <a href="https://www.tiktok.com/@portaldotlk" target="_blank"><img src="https://media.portal.lk/General/Public/tiktok.png" alt="TikTok"></a>
                    <a href="https://www.youtube.com/@Portaldotlk" target="_blank"><img src="https://media.portal.lk/General/Public/youtube.png" alt="YouTube"></a>
                    <a href="https://www.linkedin.com/company/portaldotlk/" target="_blank"><img src="https://media.portal.lk/General/Public/linkedin-01.png" alt="LinkedIn"></a>
                </div>
                <div class="legal-links">
                    <a href="#">Privacy Policy</a>
                    <a href="#">Terms & Conditions</a>
                </div>
                <div class="legal-links">
                    <a href="#">Return & Refund Policy</a>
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

  async sendOrderDeliveredEmail(orderId: string): Promise<void> {
    try {
      if (
        !process.env.ZEPTOMAIL_SMTP_USER ||
        !process.env.ZEPTOMAIL_SMTP_PASS
      ) {
        this.logger.log(
          `[DEV MODE] Order Delivered Email would be sent for order ${orderId}`,
        );
        return;
      }

      const order = await this.prisma.order.findFirst({
        where: {
          OR: [{ id: orderId }, { orderId: orderId }, { orderNumber: orderId }],
        },
        include: {
          purchase: {
            select: {
              purchaseId: true,
              deliveryMode: true,
              paymentMethod: true,
              contactNumber: true,
              deliveryAddress: {
                select: {
                  contactName: true,
                  contactNumber: true,
                  addressLine1: true,
                  addressLine2: true,
                  city: { select: { name: true } },
                  district: { select: { name: true } },
                  province: { select: { name: true } },
                },
              },
              pickupPoint: {
                select: {
                  name: true,
                  address: true,
                  phoneNumbers: true,
                },
              },
              user: { select: { email: true, fullName: true } },
            },
          },
          seller: {
            select: {
              store: { select: { storeName: true, logo: true } },
            },
          },
          items: true,
        },
      });

      if (!order || !order.purchase || !order.purchase.user?.email) {
        this.logger.warn(
          `Cannot send order delivered email: order or buyer email not found for ${orderId}`,
        );
        return;
      }

      const purchase = order.purchase as any;
      const buyerEmail = purchase.user.email;
      const buyerName = purchase.user.fullName || 'Valued Customer';

      const formattedDate = new Date(order.createdAt).toLocaleDateString(
        'en-US',
        {
          year: 'numeric',
          month: 'long',
          day: 'numeric',
        },
      );
      const formattedTime = new Date(order.createdAt).toLocaleTimeString(
        'en-US',
        {
          hour: 'numeric',
          minute: '2-digit',
        },
      );

      const addressType =
        purchase.deliveryMode === 'HOME_DELIVERY' ? 'Home' : 'Pickup Point';
      const paymentLabel =
        purchase.paymentMethod === 'CASH_ON_DELIVERY'
          ? 'Cash on delivery'
          : 'Card';

      let addressName = buyerName;
      let addressContact = purchase.contactNumber || '';
      let addressText = '';

      if (
        purchase.deliveryMode === 'HOME_DELIVERY' &&
        purchase.deliveryAddress
      ) {
        addressName = purchase.deliveryAddress.contactName;
        addressContact = purchase.deliveryAddress.contactNumber;
        const lines = [
          purchase.deliveryAddress.addressLine1,
          purchase.deliveryAddress.addressLine2,
          purchase.deliveryAddress.city?.name,
          purchase.deliveryAddress.district?.name,
          purchase.deliveryAddress.province?.name,
        ];
        addressText = lines.filter(Boolean).join(', ');
      } else if (purchase.pickupPoint) {
        addressName = purchase.pickupPoint.name;
        addressContact = purchase.pickupPoint.phoneNumbers?.[0] || '';
        addressText = [purchase.pickupPoint.name, purchase.pickupPoint.address]
          .filter(Boolean)
          .join(', ');
      }

      const itemTotals = (order.items ?? []).map((item) => ({
        productName: item.productName,
        variantName: item.variantName,
        variantOptions:
          (item.variantOptions as Array<{
            levelName: string;
            value: string;
          }>) ?? null,
        imageUrl: item.imageUrl,
        quantity: item.quantity,
        unitPrice: Number(item.unitPrice),
        subtotal: Number(item.subtotal),
      }));

      const subtotal = itemTotals.reduce(
        (s, i) => s + i.unitPrice * i.quantity,
        0,
      );
      const shippingFee = Number(order.shippingFee);
      const total = subtotal + shippingFee;

      const html = this.buildDeliveredEmailTemplate({
        buyerName,
        orderId: order.orderId,
        formattedDate,
        formattedTime,
        addressType,
        addressName,
        addressText,
        contactNumber: addressContact,
        paymentLabel,
        order: {
          orderId: order.orderId,
          subtotal,
          shippingFee,
          total,
          seller: order.seller,
          items: itemTotals,
        },
      });

      const mailOptions = {
        from: process.env.MAIL_FROM || 'Portal <noreply@portal.lk>',
        to: buyerEmail,
        subject: `Your order ${order.orderId} has been delivered`,
        html,
        text: `Hi ${buyerName}, your order ${order.orderId} has been delivered successfully. We hope everything arrived safely and that you're happy with your order. Thank you for shopping with Portal.`,
      };

      this.logger.log(
        `Sending order delivered email to ${buyerEmail} for order ${orderId}`,
      );
      const info = await this.transporter.sendMail(mailOptions);
      if (info.accepted && info.accepted.length > 0) {
        this.logger.log(
          `Order delivered email sent successfully to ${buyerEmail}`,
        );
      }
    } catch (error) {
      this.logger.error(
        `Failed to send order delivered email for ${orderId}:`,
        error.message,
      );
    }
  }

  private buildDeliveredEmailTemplate(params: {
    buyerName: string;
    orderId: string;
    formattedDate: string;
    formattedTime: string;
    addressType: string;
    addressName: string;
    addressText: string;
    contactNumber: string;
    paymentLabel: string;
    order: {
      orderId: string;
      subtotal: number;
      shippingFee: number;
      total: number;
      seller: { store: { storeName: string; logo: string | null } };
      items: Array<{
        productName: string;
        variantName: string | null;
        variantOptions: Array<{ levelName: string; value: string }> | null;
        imageUrl: string | null;
        quantity: number;
        unitPrice: number;
        subtotal: number;
      }>;
    };
  }): string {
    const formatLkr = (value: number) =>
      'Rs. ' +
      value.toLocaleString('en-LK', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });

    const sellerName = params.order.seller?.store?.storeName ?? '';

    const totalItems = (params.order.items ?? []).reduce(
      (s, i) => s + i.quantity,
      0,
    );

    const itemsHtml = (params.order.items ?? [])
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

    return `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="color-scheme" content="light dark">
    <meta name="supported-color-schemes" content="light dark">
    <style>
        :root { color-scheme: light dark; supported-color-schemes: light dark; }
        body { margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; background-color: transparent !important; }
        .email-wrapper { background-color: transparent !important; padding: 0; }
        .email-template { width: 100%; max-width: 600px; margin: 0 auto; background-color: transparent !important; padding: 0; border-radius: 12px; border: 0.5px solid #e2e8f0; box-shadow: 0px 1px 2px rgba(0,0,0,0.05); overflow: hidden; }
        .header { background-color: #6b53ff; padding: 16px; text-align: center; border-radius: 12px 12px 0 0; }
        .header img { max-width: 160px; }
        .content-wrapper { padding: 24px 24px 0px 24px; }
        .title { margin: 0 0 24px 0; font-size: 30px; letter-spacing: -0.01em; line-height: 105%; color: #0b121f; font-weight: bold; }
        .text { margin: 0 0 16px 0; font-size: 18px; letter-spacing: 0.01em; line-height: 135%; color: #4b5563; }
        .text strong { color: #0b121f; }
        .btn-container { margin: 0 0 36px 0; }
        .btn { display: inline-block; background-color: #6b53ff; color: #ffffff !important; text-decoration: none; font-size: 16px; font-weight: 600; padding: 12px 28px; border-radius: 8px; }
        .link { color: #6b53ff; text-decoration: none; }
        .divider { height: 1px; background-color: #e2e8f0; margin: 0 0 28px 0; }
        .section { margin: 0 0 28px 0; }
        .section-title-row { margin: 0 0 12px 0; }
        .section-title { font-size: 18px; font-weight: 600; color: #0b121f; letter-spacing: 0.01em; }
        .badge { display: inline-block; margin-left: 8px; background-color: #f5f5f5; border-radius: 999px; padding: 4px 12px; font-size: 13px; font-weight: 500; color: #0b121f; }
        .badge-float { float: right; }
        .info-line { margin: 0 0 6px 0; font-size: 16px; color: #4b5563; line-height: 135%; }
        .info-line:last-child { margin-bottom: 0; }
        .order-item { display: table; width: 100%; }
        .order-item-spaced { margin-bottom: 16px; padding-bottom: 16px; border-bottom: 1px solid #e2e8f0; }
        .item-image { display: table-cell; width: 72px; min-width: 72px; height: 72px; border-radius: 8px; object-fit: cover; vertical-align: top; }
        .item-image-placeholder { background-color: #f5f5f5; }
        .item-details { display: table-cell; vertical-align: top; padding-left: 16px; }
        .item-name { margin: 0 0 6px 0; font-size: 16px; font-weight: 600; color: #0b121f; line-height: 135%; }
        .item-variant { margin: 0 0 2px 0; font-size: 14px; color: #6b7280; line-height: 135%; }
        .item-variant-label { color: #4b5563; font-weight: 500; }
        .item-price { margin: 8px 0 0 0; font-size: 16px; font-weight: 600; color: #6b53ff; }
        .item-qty { margin: 2px 0 0 0; font-size: 14px; color: #6b7280; }
        .summary-row { display: table; width: 100%; margin: 0 0 12px 0; font-size: 16px; color: #0b121f; }
        .summary-row:last-child { margin-bottom: 0; }
        .summary-label { display: table-cell; text-align: left; }
        .summary-value { display: table-cell; text-align: right; }
        .summary-total { display: table; width: 100%; padding-top: 12px; border-top: 1px solid #e2e8f0; }
        .summary-total-label { display: table-cell; text-align: left; font-size: 18px; font-weight: 600; color: #0b121f; }
        .summary-total-value { display: table-cell; text-align: right; font-size: 22px; font-weight: bold; color: #0b121f; }
        .help-row { display: table; width: 100%; }
        .help-text { display: table-cell; vertical-align: middle; }
        .help-btn-cell { display: table-cell; vertical-align: middle; text-align: right; white-space: nowrap; width: 1%; }
        .btn-outline { display: inline-block; border: 1px solid #6b53ff; color: #6b53ff !important; text-decoration: none; font-size: 15px; font-weight: 600; padding: 10px 22px; border-radius: 8px; margin-left: 16px; }
        .signature { margin-top: 4px; }
        .signature-text { margin: 0 0 6px 0; font-size: 18px; letter-spacing: 0.02em; line-height: 130%; color: #4b5563; }
        .signature-name { margin: 0; font-size: 18px; letter-spacing: 0.02em; line-height: 130%; color: #0b121f; font-weight: 500; }
        .footer { text-align: center; padding: 16px 24px 24px 24px; margin-top: 0; }
        .app-title { font-size: 14px; font-weight: 400; color: #0b121f; margin-bottom: 16px; }
        .app-links { text-align: center; margin: 20px 0; white-space: nowrap; }
        .app-links a { display: inline-block; text-decoration: none; margin: 0 8px; }
        .app-links img { max-height: 40px; width: auto; max-width: 42vw; vertical-align: middle; }
        .footer-title { margin: 24px 0 16px 0; font-size: 14px; font-weight: 600; letter-spacing: 0.02em; line-height: 130%; text-transform: capitalize; color: #0b121f; }
        .social-links { text-align: center; margin: 20px 0; }
        .social-links a { text-decoration: none; margin: 0 5px; display: inline-block; }
        .social-links img { width: 24px; height: 24px; vertical-align: middle; transition: opacity 0.2s; }
        .social-links img:hover { opacity: 0.7; }
        .legal-links { margin: 0 0 8px 0; }
        .legal-links a { color: #4b5563; text-decoration: none; font-size: 12px; padding: 0 8px; }
        .copyright { margin: 0; font-size: 14px; letter-spacing: 0.02em; line-height: 130%; text-transform: capitalize; color: #4b5563; background-color: #f5f5f5; width: 100%; padding: 10px 0; text-align: center; border-top: 1px solid #e2e8f0; }

        @media (prefers-color-scheme: dark) {
            .email-template { border-color: #3a3a3c !important; }
            .title { color: #ffffff !important; }
            .text { color: #b4b4b8 !important; }
            .text strong { color: #ffffff !important; }
            .link { color: #8b7cff !important; }
            .divider { background-color: #3a3a3c !important; }
            .section-title { color: #ffffff !important; }
            .badge { background-color: #2c2c2e !important; color: #ffffff !important; }
            .info-line { color: #b4b4b8 !important; }
            .order-item-spaced { border-bottom-color: #3a3a3c !important; }
            .item-image-placeholder { background-color: #2c2c2e !important; }
            .item-name { color: #ffffff !important; }
            .item-variant { color: #9a9aa0 !important; }
            .item-variant-label { color: #b4b4b8 !important; }
            .item-price { color: #8b7cff !important; }
            .item-qty { color: #9a9aa0 !important; }
            .summary-row { color: #ffffff !important; }
            .summary-total { border-top-color: #3a3a3c !important; }
            .summary-total-label, .summary-total-value { color: #ffffff !important; }
            .btn-outline { color: #8b7cff !important; border-color: #8b7cff !important; }
            .signature-text { color: #b4b4b8 !important; }
            .signature-name { color: #ffffff !important; }
            .app-title { color: #ffffff !important; }
            .footer-title { color: #ffffff !important; }
            .legal-links a { color: #b4b4b8 !important; }
            .copyright { color: #b4b4b8 !important; background-color: #2c2c2e !important; border-top-color: #3a3a3c !important; }
        }
    </style>
</head>
<body>
    <div class="email-wrapper">
        <div class="email-template">
            <div class="header">
                <img src="https://media.portal.lk/General/Public/Portal%20Logo%20White%20PNG.png" alt="Portal Logo" style="filter: none; max-width: 160px;">
            </div>

            <div class="content-wrapper">
                <h1 class="title">Your order delivered successfully</h1>

                <p class="text">Hi ${params.buyerName},</p>
                <p class="text">Your order <strong>#${params.orderId}</strong> has been delivered successfully.</p>
                <p class="text">We hope everything arrived safely and that you're happy with your order.</p>
                <p class="text">Thank you for shopping with Portal. We hope to see you again soon.</p>

                <div class="divider"></div>

                <div class="section">
                    <div class="row-view">
                        <img src="https://media.portal.lk/General/Public/location-01.png" alt="" width="20" height="20" style="flex-shrink:0;" onerror="this.style.display='none'" />
                        <div style="flex:1;">
                            <div class="section-title-row">
                                <span class="section-title">Delivery Address</span>
                                <span class="badge">${params.addressType}</span>
                            </div>
                            <p class="info-line">${params.addressName}</p>
                            <p class="info-line">${params.contactNumber}</p>
                            <p class="info-line">${params.addressText}</p>
                        </div>
                    </div>
                </div>

                <div class="divider"></div>

                ${
                  sellerName
                    ? `
                <div class="section">
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                        <tr>
                            <td width="20" style="padding-right:8px;vertical-align:middle;">
                                <img src="https://media.portal.lk/General/Public/store-icon.png" alt="" width="20" height="20" style="display:block;" onerror="this.style.display='none'" />
                            </td>
                            <td style="font-size:14px;font-weight:bold;color:#0b121f;">${sellerName}</td>
                        </tr>
                    </table>
                </div>
                `
                    : ''
                }

                <div class="divider"></div>

                <div class="section">
                    ${itemsHtml}
                </div>

                <div class="divider"></div>

                <div class="section">
                    <div class="section-title-row">
                        <span class="section-title">Order Summary</span>
                        <span class="badge">${totalItems} Items</span>
                    </div>
                    <div style="clear: both;"></div>
                    <div class="summary-row">
                        <span class="summary-label">Subtotal</span>
                        <span class="summary-value">${formatLkr(params.order.subtotal)}</span>
                    </div>
                    <div class="summary-row">
                        <div class="row-view10">
                            <img src="https://media.portal.lk/General/Public/add-01.png" alt="" width="16" height="16" style="flex-shrink:0;display:inline-block;" onerror="this.style.display='none'" />
                            <span class="summary-label">Shipping Fee</span>
                        </div>
                        <span class="summary-value">${formatLkr(params.order.shippingFee)}</span>
                    </div>
                </div>

                <div class="box2">
                </div>

                <div class="section">
                    <div class="button-row-view">
                        <span class="text13" >You Saved</span>
                        <span class="text13" >Rs. 1,150</span>
                        <span class="text13" >on this order!</span>
                    </div>
                    <div class="row-view9">
                        <span class="summary-label">Total</span>
                        <span class="summary-total-value">${formatLkr(params.order.total)}</span>
                    </div>
                </div>

                <div class="divider"></div>

                <div class="section">
                    <p class="section-title" style="margin: 0 0 4px 0;">Payment Method</p>
                    <p class="info-line">${params.paymentLabel}</p>
                </div>

                <div class="divider"></div>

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

            <div class="footer">
                <div class="divider"></div>
                <p class="app-title">Download the Portal App Now!</p>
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
                    <a href="https://www.facebook.com/Portaldotlk" target="_blank"><img src="https://media.portal.lk/General/Public/facebook-02.png" alt="Facebook"></a>
                    <a href="https://www.instagram.com/portaldotlk/" target="_blank"><img src="https://media.portal.lk/General/Public/instagram.png" alt="Instagram"></a>
                    <a href="https://x.com/Portaldotlk" target="_blank"><img src="https://media.portal.lk/General/Public/new-twitter.png" alt="X"></a>
                    <a href="https://www.tiktok.com/@portaldotlk" target="_blank"><img src="https://media.portal.lk/General/Public/tiktok.png" alt="TikTok"></a>
                    <a href="https://www.youtube.com/@Portaldotlk" target="_blank"><img src="https://media.portal.lk/General/Public/youtube.png" alt="YouTube"></a>
                    <a href="https://www.linkedin.com/company/portaldotlk/" target="_blank"><img src="https://media.portal.lk/General/Public/linkedin-01.png" alt="LinkedIn"></a>
                </div>
                <div class="legal-links">
                    <a href="#">Privacy Policy</a>
                    <a href="#">Terms & Conditions</a>
                </div>
                <div class="legal-links">
                    <a href="#">Return & Refund Policy</a>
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

  async sendOrderDeliveryFailedEmail(orderId: string): Promise<void> {
    try {
      if (
        !process.env.ZEPTOMAIL_SMTP_USER ||
        !process.env.ZEPTOMAIL_SMTP_PASS
      ) {
        this.logger.log(
          `[DEV MODE] Order Delivery Failed Email would be sent for order ${orderId}`,
        );
        return;
      }

      const order = await this.prisma.order.findFirst({
        where: {
          OR: [{ id: orderId }, { orderId: orderId }, { orderNumber: orderId }],
        },
        include: {
          purchase: {
            select: {
              purchaseId: true,
              deliveryMode: true,
              paymentMethod: true,
              contactNumber: true,
              deliveryAddress: {
                select: {
                  contactName: true,
                  contactNumber: true,
                  addressLine1: true,
                  addressLine2: true,
                  city: { select: { name: true } },
                  district: { select: { name: true } },
                  province: { select: { name: true } },
                },
              },
              pickupPoint: {
                select: {
                  name: true,
                  address: true,
                  phoneNumbers: true,
                },
              },
              user: { select: { email: true, fullName: true } },
            },
          },
          seller: {
            select: {
              store: { select: { storeName: true, logo: true } },
            },
          },
          items: true,
        },
      });

      if (!order || !order.purchase || !order.purchase.user?.email) {
        this.logger.warn(
          `Cannot send order delivery failed email: order or buyer email not found for ${orderId}`,
        );
        return;
      }

      const purchase = order.purchase as any;
      const buyerEmail = purchase.user.email;
      const buyerName = purchase.user.fullName || 'Valued Customer';

      const formattedDate = new Date(order.createdAt).toLocaleDateString(
        'en-US',
        {
          year: 'numeric',
          month: 'long',
          day: 'numeric',
        },
      );
      const formattedTime = new Date(order.createdAt).toLocaleTimeString(
        'en-US',
        {
          hour: 'numeric',
          minute: '2-digit',
        },
      );

      const addressType =
        purchase.deliveryMode === 'HOME_DELIVERY' ? 'Home' : 'Pickup Point';
      const paymentLabel =
        purchase.paymentMethod === 'CASH_ON_DELIVERY'
          ? 'Cash on delivery'
          : 'Card';

      let addressName = buyerName;
      let addressContact = purchase.contactNumber || '';
      let addressText = '';

      if (
        purchase.deliveryMode === 'HOME_DELIVERY' &&
        purchase.deliveryAddress
      ) {
        addressName = purchase.deliveryAddress.contactName;
        addressContact = purchase.deliveryAddress.contactNumber;
        const lines = [
          purchase.deliveryAddress.addressLine1,
          purchase.deliveryAddress.addressLine2,
          purchase.deliveryAddress.city?.name,
          purchase.deliveryAddress.district?.name,
          purchase.deliveryAddress.province?.name,
        ];
        addressText = lines.filter(Boolean).join(', ');
      } else if (purchase.pickupPoint) {
        addressName = purchase.pickupPoint.name;
        addressContact = purchase.pickupPoint.phoneNumbers?.[0] || '';
        addressText = [purchase.pickupPoint.name, purchase.pickupPoint.address]
          .filter(Boolean)
          .join(', ');
      }

      const itemTotals = (order.items ?? []).map((item) => ({
        productName: item.productName,
        variantName: item.variantName,
        variantOptions:
          (item.variantOptions as Array<{
            levelName: string;
            value: string;
          }>) ?? null,
        imageUrl: item.imageUrl,
        quantity: item.quantity,
        unitPrice: Number(item.unitPrice),
        subtotal: Number(item.subtotal),
      }));

      const subtotal = itemTotals.reduce(
        (s, i) => s + i.unitPrice * i.quantity,
        0,
      );
      const shippingFee = Number(order.shippingFee);
      const total = subtotal + shippingFee;

      const html = this.buildDeliveryFailedEmailTemplate({
        buyerName,
        orderId: order.orderId,
        formattedDate,
        formattedTime,
        addressType,
        addressName,
        addressText,
        contactNumber: addressContact,
        paymentLabel,
        order: {
          orderId: order.orderId,
          subtotal,
          shippingFee,
          total,
          seller: order.seller,
          items: itemTotals,
        },
      });

      const mailOptions = {
        from: process.env.MAIL_FROM || 'Portal <noreply@portal.lk>',
        to: buyerEmail,
        subject: `Delivery of your order ${order.orderId} has failed`,
        html,
        text: `Hi ${buyerName}, unfortunately we were unable to deliver your order ${order.orderId}. The delivery was unsuccessful, and your order has been marked as Delivery Failed. We're sorry that your order could not be delivered. Thank you for choosing Portal.`,
      };

      this.logger.log(
        `Sending order delivery failed email to ${buyerEmail} for order ${orderId}`,
      );
      const info = await this.transporter.sendMail(mailOptions);
      if (info.accepted && info.accepted.length > 0) {
        this.logger.log(
          `Order delivery failed email sent successfully to ${buyerEmail}`,
        );
      }
    } catch (error) {
      this.logger.error(
        `Failed to send order delivery failed email for ${orderId}:`,
        error.message,
      );
    }
  }

  private buildDeliveryFailedEmailTemplate(params: {
    buyerName: string;
    orderId: string;
    formattedDate: string;
    formattedTime: string;
    addressType: string;
    addressName: string;
    addressText: string;
    contactNumber: string;
    paymentLabel: string;
    order: {
      orderId: string;
      subtotal: number;
      shippingFee: number;
      total: number;
      seller: { store: { storeName: string; logo: string | null } };
      items: Array<{
        productName: string;
        variantName: string | null;
        variantOptions: Array<{ levelName: string; value: string }> | null;
        imageUrl: string | null;
        quantity: number;
        unitPrice: number;
        subtotal: number;
      }>;
    };
  }): string {
    const formatLkr = (value: number) =>
      'Rs. ' +
      value.toLocaleString('en-LK', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });

    const sellerName = params.order.seller?.store?.storeName ?? '';

    const totalItems = (params.order.items ?? []).reduce(
      (s, i) => s + i.quantity,
      0,
    );

    const itemsHtml = (params.order.items ?? [])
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

    return `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="color-scheme" content="light dark">
    <meta name="supported-color-schemes" content="light dark">
    <style>
        :root { color-scheme: light dark; supported-color-schemes: light dark; }
        body { margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; background-color: transparent !important; }
        .email-wrapper { background-color: transparent !important; padding: 0; }
        .email-template { width: 100%; max-width: 600px; margin: 0 auto; background-color: transparent !important; padding: 0; border-radius: 12px; border: 0.5px solid #e2e8f0; box-shadow: 0px 1px 2px rgba(0,0,0,0.05); overflow: hidden; }
        .header { background-color: #6b53ff; padding: 16px; text-align: center; border-radius: 12px 12px 0 0; }
        .header img { max-width: 160px; }
        .content-wrapper { padding: 24px 24px 0px 24px; }
        .title { margin: 0 0 24px 0; font-size: 30px; letter-spacing: -0.01em; line-height: 105%; color: #0b121f; font-weight: bold; }
        .text { margin: 0 0 16px 0; font-size: 18px; letter-spacing: 0.01em; line-height: 135%; color: #4b5563; }
        .text strong { color: #0b121f; }
        .btn-container { margin: 0 0 36px 0; }
        .btn { display: inline-block; background-color: #6b53ff; color: #ffffff !important; text-decoration: none; font-size: 16px; font-weight: 600; padding: 12px 28px; border-radius: 8px; }
        .link { color: #6b53ff; text-decoration: none; }
        .divider { height: 1px; background-color: #e2e8f0; margin: 0 0 28px 0; }
        .section { margin: 0 0 28px 0; }
        .section-title-row { margin: 0 0 12px 0; }
        .section-title { font-size: 18px; font-weight: 600; color: #0b121f; letter-spacing: 0.01em; }
        .badge { display: inline-block; margin-left: 8px; background-color: #f5f5f5; border-radius: 999px; padding: 4px 12px; font-size: 13px; font-weight: 500; color: #0b121f; }
        .badge-float { float: right; }
        .info-line { margin: 0 0 6px 0; font-size: 16px; color: #4b5563; line-height: 135%; }
        .info-line:last-child { margin-bottom: 0; }
        .order-item { display: table; width: 100%; }
        .order-item-spaced { margin-bottom: 16px; padding-bottom: 16px; border-bottom: 1px solid #e2e8f0; }
        .item-image { display: table-cell; width: 72px; min-width: 72px; height: 72px; border-radius: 8px; object-fit: cover; vertical-align: top; }
        .item-image-placeholder { background-color: #f5f5f5; }
        .item-details { display: table-cell; vertical-align: top; padding-left: 16px; }
        .item-name { margin: 0 0 6px 0; font-size: 16px; font-weight: 600; color: #0b121f; line-height: 135%; }
        .item-variant { margin: 0 0 2px 0; font-size: 14px; color: #6b7280; line-height: 135%; }
        .item-variant-label { color: #4b5563; font-weight: 500; }
        .item-price { margin: 8px 0 0 0; font-size: 16px; font-weight: 600; color: #6b53ff; }
        .item-qty { margin: 2px 0 0 0; font-size: 14px; color: #6b7280; }
        .summary-row { display: table; width: 100%; margin: 0 0 12px 0; font-size: 16px; color: #0b121f; }
        .summary-row:last-child { margin-bottom: 0; }
        .summary-label { display: table-cell; text-align: left; }
        .summary-value { display: table-cell; text-align: right; }
        .summary-total { display: table; width: 100%; padding-top: 12px; border-top: 1px solid #e2e8f0; }
        .summary-total-label { display: table-cell; text-align: left; font-size: 18px; font-weight: 600; color: #0b121f; }
        .summary-total-value { display: table-cell; text-align: right; font-size: 22px; font-weight: bold; color: #0b121f; }
        .help-row { display: table; width: 100%; }
        .help-text { display: table-cell; vertical-align: middle; }
        .help-btn-cell { display: table-cell; vertical-align: middle; text-align: right; white-space: nowrap; width: 1%; }
        .btn-outline { display: inline-block; border: 1px solid #6b53ff; color: #6b53ff !important; text-decoration: none; font-size: 15px; font-weight: 600; padding: 10px 22px; border-radius: 8px; margin-left: 16px; }
        .signature { margin-top: 4px; }
        .signature-text { margin: 0 0 6px 0; font-size: 18px; letter-spacing: 0.02em; line-height: 130%; color: #4b5563; }
        .signature-name { margin: 0; font-size: 18px; letter-spacing: 0.02em; line-height: 130%; color: #0b121f; font-weight: 500; }
        .footer { text-align: center; padding: 16px 24px 24px 24px; margin-top: 0; }
        .app-title { font-size: 14px; font-weight: 400; color: #0b121f; margin-bottom: 16px; }
        .app-links { text-align: center; margin: 20px 0; white-space: nowrap; }
        .app-links a { display: inline-block; text-decoration: none; margin: 0 8px; }
        .app-links img { max-height: 40px; width: auto; max-width: 42vw; vertical-align: middle; }
        .footer-title { margin: 24px 0 16px 0; font-size: 14px; font-weight: 600; letter-spacing: 0.02em; line-height: 130%; text-transform: capitalize; color: #0b121f; }
        .social-links { text-align: center; margin: 20px 0; }
        .social-links a { text-decoration: none; margin: 0 5px; display: inline-block; }
        .social-links img { width: 24px; height: 24px; vertical-align: middle; transition: opacity 0.2s; }
        .social-links img:hover { opacity: 0.7; }
        .legal-links { margin: 0 0 8px 0; }
        .legal-links a { color: #4b5563; text-decoration: none; font-size: 12px; padding: 0 8px; }
        .copyright { margin: 0; font-size: 14px; letter-spacing: 0.02em; line-height: 130%; text-transform: capitalize; color: #4b5563; background-color: #f5f5f5; width: 100%; padding: 10px 0; text-align: center; border-top: 1px solid #e2e8f0; }

        @media (prefers-color-scheme: dark) {
            .email-template { border-color: #3a3a3c !important; }
            .title { color: #ffffff !important; }
            .text { color: #b4b4b8 !important; }
            .text strong { color: #ffffff !important; }
            .link { color: #8b7cff !important; }
            .divider { background-color: #3a3a3c !important; }
            .section-title { color: #ffffff !important; }
            .badge { background-color: #2c2c2e !important; color: #ffffff !important; }
            .info-line { color: #b4b4b8 !important; }
            .order-item-spaced { border-bottom-color: #3a3a3c !important; }
            .item-image-placeholder { background-color: #2c2c2e !important; }
            .item-name { color: #ffffff !important; }
            .item-variant { color: #9a9aa0 !important; }
            .item-variant-label { color: #b4b4b8 !important; }
            .item-price { color: #8b7cff !important; }
            .item-qty { color: #9a9aa0 !important; }
            .summary-row { color: #ffffff !important; }
            .summary-total { border-top-color: #3a3a3c !important; }
            .summary-total-label, .summary-total-value { color: #ffffff !important; }
            .btn-outline { color: #8b7cff !important; border-color: #8b7cff !important; }
            .signature-text { color: #b4b4b8 !important; }
            .signature-name { color: #ffffff !important; }
            .app-title { color: #ffffff !important; }
            .footer-title { color: #ffffff !important; }
            .legal-links a { color: #b4b4b8 !important; }
            .copyright { color: #b4b4b8 !important; background-color: #2c2c2e !important; border-top-color: #3a3a3c !important; }
        }
    </style>
</head>
<body>
    <div class="email-wrapper">
        <div class="email-template">
            <div class="header">
                <img src="https://media.portal.lk/General/Public/Portal%20Logo%20White%20PNG.png" alt="Portal Logo" style="filter: none; max-width: 160px;">
            </div>

            <div class="content-wrapper">
                <h1 class="title">Delivery of your order has failed</h1>

                <p class="text">Hi ${params.buyerName},</p>
                <p class="text">Unfortunately, we were unable to deliver your order <strong>#${params.orderId}</strong>.</p>
                <p class="text">The delivery was unsuccessful, and your order has been marked as Delivery Failed.</p>
                <p class="text">We're sorry that your order could not be delivered.</p>
                <p class="text">Thank you for choosing Portal.</p>

                <div class="divider"></div>

                <div class="section">
                    <div class="row-view">
                        <img src="https://media.portal.lk/General/Public/location-01.png" alt="" width="20" height="20" style="flex-shrink:0;" onerror="this.style.display='none'" />
                        <div style="flex:1;">
                            <div class="section-title-row">
                                <span class="section-title">Delivery Address</span>
                                <span class="badge">${params.addressType}</span>
                            </div>
                            <p class="info-line">${params.addressName}</p>
                            <p class="info-line">${params.contactNumber}</p>
                            <p class="info-line">${params.addressText}</p>
                        </div>
                    </div>
                </div>

                <div class="divider"></div>

                ${
                  sellerName
                    ? `
                <div class="section">
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                        <tr>
                            <td width="20" style="padding-right:8px;vertical-align:middle;">
                                <img src="https://media.portal.lk/General/Public/store-icon.png" alt="" width="20" height="20" style="display:block;" onerror="this.style.display='none'" />
                            </td>
                            <td style="font-size:14px;font-weight:bold;color:#0b121f;">${sellerName}</td>
                        </tr>
                    </table>
                </div>
                `
                    : ''
                }

                <div class="divider"></div>

                <div class="section">
                    ${itemsHtml}
                </div>

                <div class="divider"></div>

                <div class="section">
                    <div class="section-title-row">
                        <span class="section-title">Order Summary</span>
                        <span class="badge">${totalItems} Items</span>
                    </div>
                    <div style="clear: both;"></div>
                    <div class="summary-row">
                        <span class="summary-label">Subtotal</span>
                        <span class="summary-value">${formatLkr(params.order.subtotal)}</span>
                    </div>
                    <div class="summary-row">
                        <div class="row-view10">
                            <img src="https://media.portal.lk/General/Public/add-01.png" alt="" width="16" height="16" style="flex-shrink:0;display:inline-block;" onerror="this.style.display='none'" />
                            <span class="summary-label">Shipping Fee</span>
                        </div>
                        <span class="summary-value">${formatLkr(params.order.shippingFee)}</span>
                    </div>
                </div>

                <div class="box2">
                </div>

                <div class="section">
                    <div class="button-row-view">
                        <span class="text13" >You Saved</span>
                        <span class="text13" >Rs. 1,150</span>
                        <span class="text13" >on this order!</span>
                    </div>
                    <div class="row-view9">
                        <span class="summary-label">Total</span>
                        <span class="summary-total-value">${formatLkr(params.order.total)}</span>
                    </div>
                </div>

                <div class="divider"></div>

                <div class="section">
                    <p class="section-title" style="margin: 0 0 4px 0;">Payment Method</p>
                    <p class="info-line">${params.paymentLabel}</p>
                </div>

                <div class="divider"></div>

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

            <div class="footer">
                <div class="divider"></div>
                <p class="app-title">Download the Portal App Now!</p>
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
                    <a href="https://www.facebook.com/Portaldotlk" target="_blank"><img src="https://media.portal.lk/General/Public/facebook-02.png" alt="Facebook"></a>
                    <a href="https://www.instagram.com/portaldotlk/" target="_blank"><img src="https://media.portal.lk/General/Public/instagram.png" alt="Instagram"></a>
                    <a href="https://x.com/Portaldotlk" target="_blank"><img src="https://media.portal.lk/General/Public/new-twitter.png" alt="X"></a>
                    <a href="https://www.tiktok.com/@portaldotlk" target="_blank"><img src="https://media.portal.lk/General/Public/tiktok.png" alt="TikTok"></a>
                    <a href="https://www.youtube.com/@Portaldotlk" target="_blank"><img src="https://media.portal.lk/General/Public/youtube.png" alt="YouTube"></a>
                    <a href="https://www.linkedin.com/company/portaldotlk/" target="_blank"><img src="https://media.portal.lk/General/Public/linkedin-01.png" alt="LinkedIn"></a>
                </div>
                <div class="legal-links">
                    <a href="#">Privacy Policy</a>
                    <a href="#">Terms & Conditions</a>
                </div>
                <div class="legal-links">
                    <a href="#">Return & Refund Policy</a>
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
}
