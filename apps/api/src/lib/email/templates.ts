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
        "Jika ada masalah dengan barang, buka sengketa sebelum waktu tersebut.",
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
      subject: `Sengketa dibuka: ${text(data.order_number)}`,
      heading: "Sengketa dibuka",
      paragraphs: [
        `Pembeli membuka sengketa untuk pesanan ${text(data.order_number)}.`,
        `Berikan respon sebelum ${text(data.deadline)}.`,
      ],
      cta: { label: "Lihat Sengketa", url: text(data.url) },
    }),
  },
  dispute_responded: {
    category: "order",
    render: (data) => ({
      subject: `Penjual merespon sengketa ${text(data.order_number)}`,
      heading: "Penjual merespon sengketa",
      paragraphs: ["Penjual sudah memberi respon. Admin akan meninjau dan memutuskan."],
      cta: { label: "Lihat Sengketa", url: text(data.url) },
    }),
  },
  dispute_resolved: {
    category: "order",
    render: (data) => ({
      subject: `Keputusan sengketa ${text(data.order_number)}`,
      heading: "Keputusan sengketa",
      paragraphs: [`Keputusan admin: ${text(data.resolution)}.`, text(data.note)].filter(
        (line) => line.length > 0,
      ),
      cta: { label: "Lihat Sengketa", url: text(data.url) },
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
      footerNote: "Atur notifikasi nego di halaman pengaturan notifikasi.",
    }),
  },
  chat_digest: {
    category: "chat",
    render: (data) => ({
      subject: `Pesan baru tentang ${text(data.product_title)}`,
      heading: "Kamu punya pesan yang belum dibaca",
      paragraphs: [`${text(data.count)} pesan belum dibaca dari ${text(data.sender_name)}.`],
      cta: { label: "Buka Chat", url: text(data.url) },
      footerNote: "Atur notifikasi chat di halaman pengaturan notifikasi.",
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
  const footer =
    definition.category === "offer" || definition.category === "chat"
      ? `<p style="font-size:12px;color:#6b7280">${escapeHtml(content.footerNote ?? "")} <a href="${escapeHtml(preferenceLink)}">Atur notifikasi</a></p>`
      : "";
  const button = content.cta
    ? `<p><a href="${escapeHtml(content.cta.url)}" style="display:inline-block;background:#111827;color:#ffffff;padding:12px 20px;border-radius:8px;text-decoration:none">${escapeHtml(content.cta.label)}</a></p>`
    : "";
  const html = `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(content.subject)}</title></head><body style="margin:0;background:#f3f4f6;font-family:Arial,Helvetica,sans-serif;color:#111827"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px"><table role="presentation" width="100%" style="max-width:560px;background:#ffffff;border-radius:12px;padding:24px"><tr><td><p style="font-weight:bold;font-size:18px">${escapeHtml(context.appName)}</p><h1 style="font-size:20px">${escapeHtml(content.heading)}</h1>${content.paragraphs.map((paragraph) => `<p style="line-height:1.5">${escapeHtml(paragraph)}</p>`).join("")}${button}${footer}</td></tr></table></td></tr></table></body></html>`;
  const textBody = [
    content.heading,
    "",
    ...content.paragraphs,
    ...(content.cta ? ["", `${content.cta.label}: ${content.cta.url}`] : []),
    ...(footer ? ["", `Atur notifikasi: ${preferenceLink}`] : []),
  ].join("\n");
  return { subject: content.subject, html, text: textBody };
}

export function templateCategory(template: EmailTemplateName): EmailCategory {
  const definition: TemplateDefinition = emailTemplates[template];
  return definition.category;
}
