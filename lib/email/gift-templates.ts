import { BRAND } from "@/lib/brand";
import { EMAIL_COLORS, emailButton, emailKicker, emailPanel, emailParagraph, emailShell } from "./email-layout";

export interface GiftEmailContent {
  subject: string;
  text: string;
  html: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Sent to the buyer right after a gift is paid for. Transactional, so no unsubscribe link. */
export function giftPurchaseEmail(input: {
  code: string;
  redeemUrl: string;
  tierName: string;
  recipientName: string | null;
  purchaserName: string | null;
}): GiftEmailContent {
  const forWhom = input.recipientName ? ` for ${input.recipientName}` : "";
  const subject = input.recipientName
    ? `Your ${BRAND.product} gift for ${input.recipientName}`
    : `Your ${BRAND.product} gift is ready`;
  const greeting = input.purchaserName ? `${input.purchaserName},` : "Hello,";

  const textParagraphs = [
    greeting,
    `Thank you. Your gift of a year of ${input.tierName}${forWhom} is ready to give.`,
    `Gift code: ${input.code}`,
    `Send them this link, or write the code in a card. They'll open it, make an account and add the gift, and their year starts the day they redeem it:\n${input.redeemUrl}`,
    `The code doesn't expire, and the year doesn't renew or charge them anything.`,
    `If you have any trouble, just reply to this email.`,
    `Jack`,
  ];

  const p = (text: string) => emailParagraph(escapeHtml(text));
  const codePanel = emailPanel(
    emailKicker("Gift code") +
      `<p style="margin:0;font-family:'Courier New',monospace;font-size:22px;letter-spacing:0.16em;color:${EMAIL_COLORS.ink};">${escapeHtml(input.code)}</p>`,
  );
  const html = emailShell({
    brand: BRAND.product,
    preheader: `Your gift of a year of ${input.tierName}${forWhom} is ready to give.`,
    kicker: "A gift",
    title: input.recipientName ? `A year for ${input.recipientName}` : "Your gift is ready",
    bodyHtml: [
      p(greeting),
      p(textParagraphs[1]),
      codePanel,
      p("Send them this link, or write the code in a card. They'll open it, make an account and add the gift, and their year starts the day they redeem it."),
      emailButton("Open the gift link", input.redeemUrl),
      emailParagraph(escapeHtml(textParagraphs[4]), { dim: true, size: 15 }),
      emailParagraph(escapeHtml(textParagraphs[5]), { dim: true, size: 15 }),
      p("Jack"),
    ].join("\n"),
    footerHtml: `${escapeHtml(BRAND.product)} · a personal yearly planner built on your real chart`,
  });

  return { subject, text: textParagraphs.join("\n\n"), html };
}
