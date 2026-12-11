import { wibDayKey } from "@preloved/shared";
import { now } from "../time/clock";

export type EmailCategory = "account" | "order" | "offer" | "chat" | "admin";

export type EmailContent = {
  subject: string;
  heading: string;
  paragraphs: string[];
  cta?: { label: string; url: string };
  footerNote?: string;
};

export type TemplateData = Record<string, string | number | null | undefined>;

type TemplateDefinition = { category: EmailCategory; render: (data: TemplateData) => EmailContent };

const text = (value: TemplateData[string]) => (value === null || value === undefined ? "" : String(value));

export const emailTemplates = {
  verify_email: {
    category: "account",
    render: (data) => ({
      subject: "Verifikasi email kamu",
      heading: `Halo, ${text(data.name)}`,
      paragraphs: [
        "Terima kasih sudah mendaftar. Klik tombol di bawah untuk memverifikasi email kamu.",
        "Tautan berlaku 24 jam.",
      ],
      cta: { label: "Verifikasi Email", url: text(data.url) },
    }),
  },
  password_reset: {
    category: "account",
    render: (data) => ({
      subject: "Atur ulang password",
      heading: "Permintaan atur ulang password",
      paragraphs: [
        "Kami menerima permintaan untuk mengatur ulang password akun kamu. Tautan berlaku 1 jam.",
        "Jika kamu tidak meminta ini, abaikan email ini.",
      ],
      cta: { label: "Atur Ulang Password", url: text(data.url) },
    }),
  },
  password_changed: {
    category: "account",
    render: () => ({
      subject: "Password kamu sudah diganti",
      heading: "Password diganti",
      paragraphs: [
        "Password akun kamu baru saja diganti. Semua sesi lain sudah dikeluarkan.",
        "Jika ini bukan kamu, segera atur ulang password dan hubungi kami.",
      ],
    }),
  },
  password_changed_by_admin: {
    category: "account",
    render: () => ({
      subject: "Password kamu diubah oleh admin",
      heading: "Password diubah oleh admin",
      paragraphs: [
        "Admin Preloved baru saja mengubah password akun kamu. Semua sesi sudah dikeluarkan.",
        "Masuk dengan password baru dari admin, lalu segera ganti password di halaman Keamanan akun.",
        "Jika kamu tidak meminta perubahan ini, hubungi kami.",
      ],
    }),
  },
  email_change_new: {
    category: "account",
    render: (data) => ({
      subject: "Konfirmasi email baru",
      heading: "Konfirmasi email baru",
      paragraphs: ["Klik tombol di bawah untuk memakai email ini di akun kamu. Tautan berlaku 24 jam."],
      cta: { label: "Konfirmasi Email", url: text(data.url) },
    }),
  },
  email_change_old: {
    category: "account",
    render: (data) => ({
      subject: "Email akun kamu diganti",
      heading: "Email akun diganti",
      paragraphs: [
        `Email akun kamu diganti ke ${text(data.new_email)}.`,
        "Jika ini bukan kamu, klik tombol di bawah dalam 48 jam untuk membatalkan perubahan.",
      ],
      cta: { label: "Batalkan Perubahan", url: text(data.url) },
    }),
  },
  email_change_cancelled: {
    category: "account",
    render: () => ({
      subject: "Perubahan email dibatalkan",
      heading: "Perubahan email dibatalkan",
      paragraphs: ["Email akun kamu dikembalikan. Semua sesi sudah dikeluarkan. Segera ganti password kamu."],
    }),
  },
  new_device_login: {
    category: "account",
    render: (data) => ({
      subject: "Login dari perangkat baru",
      heading: "Login dari perangkat baru",
      paragraphs: [
        `Akun kamu baru saja masuk dari perangkat baru (${text(data.user_agent)}, IP ${text(data.ip)}) pada ${text(data.time)}.`,
        "Jika ini bukan kamu, segera ganti password dan keluarkan sesi lain di pengaturan keamanan.",
      ],
      cta: { label: "Buka Keamanan Akun", url: text(data.url) },
    }),
  },
  google_linked: {
    category: "account",
    render: () => ({
      subject: "Akun Google terhubung",
      heading: "Akun Google terhubung",
      paragraphs: [
        "Akun Google kamu sekarang terhubung dan bisa dipakai untuk masuk.",
        "Jika ini bukan kamu, hubungi kami segera.",
      ],
    }),
  },
  bank_account_changed: {
    category: "account",
    render: (data) => ({
      subject: "Rekening bank ditambah atau diubah",
      heading: "Perubahan rekening bank",
      paragraphs: [
        `Rekening ${text(data.bank_name)} berakhiran ${text(data.last4)} baru saja ditambah atau diubah.`,
        "Rekening ini bisa dipakai untuk penarikan setelah masa tunggu selesai. Jika ini bukan kamu, segera hubungi kami.",
      ],
    }),
  },
  account_suspended: {
    category: "account",
    render: (data) => ({
      subject: "Akun kamu dibekukan",
      heading: "Akun dibekukan",
      paragraphs: [
        `Akun kamu dibekukan oleh admin. Alasan: ${text(data.reason)}.`,
        "Pesanan yang berjalan tetap diproses.",
      ],
    }),
  },
  account_deleted: {
    category: "account",
    render: () => ({
      subject: "Akun kamu sudah dihapus",
      heading: "Akun dihapus",
      paragraphs: [
        "Akun kamu sudah dihapus dan data pribadi sudah dianonimkan. Terima kasih sudah memakai layanan kami.",
      ],
    }),
  },
  order_paid_buyer: {
    category: "order",
    render: (data) => ({
      subject: `Pembayaran diterima: ${text(data.order_number)}`,
      heading: "Pembayaran berhasil",
      paragraphs: [
        `Pembayaran untuk ${text(data.product_title)} sudah kami terima. Dana ditahan aman sampai pesanan selesai.`,
      ],
      cta: { label: "Lihat Pesanan", url: text(data.url) },
    }),
  },
  order_paid_seller: {
    category: "order",
    render: (data) => ({
      subject: `Pesanan baru: ${text(data.order_number)}`,
      heading: "Ada pesanan baru",
      paragraphs: [
        `${text(data.product_title)} sudah dibayar. Kirim barang dan masukkan nomor resi sebelum ${text(data.deadline)}.`,
      ],
      cta: { label: "Proses Pesanan", url: text(data.url) },
    }),
  },
  ship_deadline_reminder: {
    category: "order",
    render: (data) => ({
      subject: `Segera kirim pesanan ${text(data.order_number)}`,
      heading: "Batas kirim mendekat",
      paragraphs: [
        `Masukkan nomor resi sebelum ${text(data.deadline)}. Jika lewat, pesanan dibatalkan otomatis.`,
      ],
      cta: { label: "Input Resi", url: text(data.url) },
    }),
  },
  order_shipped: {
    category: "order",
    render: (data) => ({
      subject: `Pesanan dikirim: ${text(data.order_number)}`,
      heading: "Pesanan sedang dikirim",
      paragraphs: [
        `Kurir: ${text(data.courier)}. Nomor resi: ${text(data.tracking_number)}.`,
        'Klik "Pesanan Diterima" setelah barang sampai dan sesuai.',
      ],
      cta: { label: "Lihat Pesanan", url: text(data.url) },
    }),
  },
  auto_complete_reminder: {
    category: "order",
    render: (data) => ({
      subject: `Pesanan ${text(data.order_number)} akan selesai otomatis`,
      heading: "Pesanan akan selesai otomatis",
      paragraphs: [
        `Pesanan akan selesai otomatis pada ${text(data.auto_complete_at)}.`,
        "Jika ada masalah dengan barang, ajukan komplain sebelum waktu tersebut.",
      ],
      cta: { label: "Lihat Pesanan", url: text(data.url) },
    }),
  },
  order_completed_seller: {
    category: "order",
    render: (data) => ({
      subject: `Pesanan selesai: ${text(data.order_number)}`,
      heading: "Dana sudah masuk saldo",
      paragraphs: [`Pesanan selesai. Dana bersih ${text(data.amount)} sudah masuk ke saldo tersedia.`],
      cta: { label: "Lihat Saldo", url: text(data.url) },
    }),
  },
  order_cancelled: {
    category: "order",
    render: (data) => ({
      subject: `Pesanan dibatalkan: ${text(data.order_number)}`,
      heading: "Pesanan dibatalkan",
      paragraphs: [`Pesanan dibatalkan. Alasan: ${text(data.reason)}.`],
      cta: { label: "Lihat Pesanan", url: text(data.url) },
    }),
  },
  refund_credited: {
    category: "order",
    render: (data) => ({
      subject: "Dana refund masuk saldo",
      heading: "Refund masuk saldo",
      paragraphs: [
        `Dana ${text(data.amount)} untuk pesanan ${text(data.order_number)} sudah masuk ke saldo tersedia.`,
        "Kamu bisa menarik saldo ke rekening bank.",
      ],
      cta: { label: "Lihat Saldo", url: text(data.url) },
    }),
  },
  late_payment_refunded: {
    category: "order",
    render: (data) => ({
      subject: "Pembayaran terlambat dikembalikan ke saldo",
      heading: "Pembayaran terlambat",
      paragraphs: [
        `Pembayaran untuk pesanan ${text(data.order_number)} masuk setelah batas waktu. Dana ${text(data.amount)} sudah dikembalikan ke saldo kamu.`,
      ],
      cta: { label: "Lihat Saldo", url: text(data.url) },
    }),
  },
  dispute_opened: {
    category: "order",
    render: (data) => ({
      subject: `Komplain diajukan: ${text(data.order_number)}`,
      heading: "Komplain diajukan",
      paragraphs: [
        `Pembeli mengajukan komplain untuk pesanan ${text(data.order_number)}.`,
        `Berikan tanggapan sebelum ${text(data.deadline)}.`,
      ],
      cta: { label: "Lihat Komplain", url: text(data.url) },
    }),
  },
  dispute_responded: {
    category: "order",
    render: (data) => ({
      subject: `Penjual menanggapi komplain ${text(data.order_number)}`,
      heading: "Penjual menanggapi komplain",
      paragraphs: ["Penjual sudah memberi tanggapan. Admin akan meninjau dan memutuskan."],
      cta: { label: "Lihat Komplain", url: text(data.url) },
    }),
  },
  dispute_resolved: {
    category: "order",
    render: (data) => ({
      subject: `Keputusan komplain ${text(data.order_number)}`,
      heading: "Keputusan komplain",
      paragraphs: [`Keputusan admin: ${text(data.resolution)}.`, text(data.note)].filter(
        (line) => line.length > 0,
      ),
      cta: { label: "Lihat Komplain", url: text(data.url) },
    }),
  },
  withdrawal_status: {
    category: "order",
    render: (data) => ({
      subject: `Penarikan dana: ${text(data.status_label)}`,
      heading: `Penarikan ${text(data.status_label)}`,
      paragraphs: [
        `Penarikan ${text(data.amount)} ke ${text(data.bank_name)} berakhiran ${text(data.last4)} berstatus: ${text(data.status_label)}.`,
        text(data.note),
      ].filter((line) => line.length > 0),
      cta: { label: "Lihat Penarikan", url: text(data.url) },
    }),
  },
  offer_event: {
    category: "offer",
    render: (data) => ({
      subject: text(data.subject),
      heading: text(data.subject),
      paragraphs: [text(data.body)],
      cta: { label: "Buka Chat", url: text(data.url) },
      footerNote: "Email ini dikirim karena notifikasi nego kamu aktif.",
    }),
  },
  chat_digest: {
    category: "chat",
    render: (data) => ({
      subject: `Pesan baru tentang ${text(data.product_title)}`,
      heading: "Kamu punya pesan yang belum dibaca",
      paragraphs: [`${text(data.count)} pesan belum dibaca dari ${text(data.sender_name)}.`],
      cta: { label: "Buka Chat", url: text(data.url) },
      footerNote: "Email ini dikirim karena notifikasi chat kamu aktif.",
    }),
  },
  admin_alert: {
    category: "admin",
    render: (data) => ({
      subject: `[Admin] ${text(data.subject)}`,
      heading: text(data.subject),
      paragraphs: [text(data.body)],
      cta: data.url ? { label: "Buka Panel Admin", url: text(data.url) } : undefined,
    }),
  },
} satisfies Record<string, TemplateDefinition>;

export type EmailTemplateName = keyof typeof emailTemplates;

const BRAND_COLOR = "#00683d";
const MUTED_COLOR = "#6b7280";

const footerReasons: Record<EmailCategory, string> = {
  account: "Email ini dikirim karena ada aktivitas penting di akun kamu.",
  order: "Email ini dikirim karena ada pembaruan pesanan atau saldo kamu.",
  offer: "",
  chat: "",
  admin: "Email ini dikirim ke tim admin.",
};

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function renderEmail(
  template: EmailTemplateName,
  data: TemplateData,
  context: { appName: string; appUrl: string },
): { subject: string; html: string; text: string } {
  const definition: TemplateDefinition = emailTemplates[template];
  const content = definition.render(data);
  const preferenceLink = `${context.appUrl}/account/notifications`;
  const hasPreferenceLink = definition.category === "offer" || definition.category === "chat";
  const reason = hasPreferenceLink ? (content.footerNote ?? "") : footerReasons[definition.category];
  const copyright = `© ${wibDayKey(now()).slice(0, 4)} ${context.appName}`;
  const preheader = content.paragraphs[0] ?? content.heading;

  const paragraphsHtml = content.paragraphs
    .map(
      (paragraph) =>
        `<p style="margin:0 0 12px;font-size:15px;line-height:1.6;color:#374151">${escapeHtml(paragraph)}</p>`,
    )
    .join("");
  const ctaHtml = content.cta
    ? `<p style="margin:24px 0 0"><a href="${escapeHtml(content.cta.url)}" style="display:inline-block;background:${BRAND_COLOR};color:#ffffff;padding:12px 24px;border-radius:8px;font-size:15px;font-weight:600;text-decoration:none">${escapeHtml(content.cta.label)}</a></p><p style="margin:20px 0 0;font-size:13px;line-height:1.5;color:${MUTED_COLOR}">Tombol tidak bisa diklik? Salin tautan ini ke browser:<br><a href="${escapeHtml(content.cta.url)}" style="color:${BRAND_COLOR};word-break:break-all">${escapeHtml(content.cta.url)}</a></p>`
    : "";
  const preferenceHtml = hasPreferenceLink
    ? ` <a href="${escapeHtml(preferenceLink)}" style="color:${MUTED_COLOR};text-decoration:underline">Atur notifikasi</a>`
    : "";
  const footerHtml = `<tr><td align="center" style="padding:20px 24px 0;font-size:12px;line-height:1.6;color:${MUTED_COLOR};text-align:center">${reason ? `<p style="margin:0 0 4px">${escapeHtml(reason)}${preferenceHtml}</p>` : ""}<p style="margin:0">${escapeHtml(copyright)}</p></td></tr>`;

  const html = `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(content.subject)}</title></head><body style="margin:0;padding:0;background:#f4f4f0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#111827"><div style="display:none;max-height:0;overflow:hidden;opacity:0">${escapeHtml(preheader)}</div><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f0"><tr><td align="center" style="padding:32px 12px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px"><tr><td style="background:#ffffff;border:1px solid #e5e5df;border-radius:12px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="padding:20px 28px;border-bottom:1px solid #eeeee8"><a href="${escapeHtml(context.appUrl)}" style="font-size:18px;font-weight:700;color:${BRAND_COLOR};text-decoration:none">${escapeHtml(context.appName)}</a></td></tr><tr><td style="padding:28px"><h1 style="margin:0 0 16px;font-size:20px;line-height:1.3;color:#111827">${escapeHtml(content.heading)}</h1>${paragraphsHtml}${ctaHtml}</td></tr></table></td></tr>${footerHtml}</table></td></tr></table></body></html>`;

  const textBody = [
    content.heading,
    "",
    ...content.paragraphs,
    ...(content.cta ? ["", `${content.cta.label}: ${content.cta.url}`] : []),
    "",
    "---",
    ...(reason ? [reason] : []),
    ...(hasPreferenceLink ? [`Atur notifikasi: ${preferenceLink}`] : []),
    copyright,
  ].join("\n");
  return { subject: content.subject, html, text: textBody };
}

export function templateCategory(template: EmailTemplateName): EmailCategory {
  const definition: TemplateDefinition = emailTemplates[template];
  return definition.category;
}
