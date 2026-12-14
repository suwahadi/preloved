import sharp from "sharp";

type Artwork = { from: string; to: string; ink: string; shape: string };

const CANVAS_WIDTH = 1350;
const CANVAS_HEIGHT = 600;

export const categoryArtwork: Record<string, Artwork> = {
  atasan: {
    from: "#F4E9DB",
    to: "#D9C2A5",
    ink: "#B08A60",
    shape: `<path d="M140 40 L100 50 L20 110 L60 170 L100 145 L100 360 L300 360 L300 145 L340 170 L380 110 L300 50 L260 40 Q200 95 140 40 Z"/>`,
  },
  bawahan: {
    from: "#E3EBF5",
    to: "#AFC4DD",
    ink: "#5F7FA6",
    shape: `<path d="M110 30 L290 30 L320 370 L225 370 L200 130 L175 370 L80 370 Z"/><rect x="110" y="30" width="180" height="26" opacity="0.35" fill="#FFFFFF"/>`,
  },
  "dress-jumpsuit": {
    from: "#F7E3E7",
    to: "#E3B3BE",
    ink: "#B76E80",
    shape: `<path d="M160 30 L180 30 L185 70 L215 70 L220 30 L240 30 L252 110 L232 150 L335 370 L65 370 L168 150 L148 110 Z"/>`,
  },
  outerwear: {
    from: "#E8EDE1",
    to: "#BCC9AE",
    ink: "#6F8460",
    shape: `<path d="M150 30 L95 45 L40 120 L40 340 L95 340 L100 170 L100 370 L193 370 L193 95 Z"/><path d="M250 30 L305 45 L360 120 L360 340 L305 340 L300 170 L300 370 L207 370 L207 95 Z"/>`,
  },
  "busana-muslim": {
    from: "#F0E8F4",
    to: "#CDBBDA",
    ink: "#8C6FA3",
    shape: `<path d="M200 20 C150 20 128 60 128 100 C128 132 100 160 90 190 L60 370 L340 370 L310 190 C300 160 272 132 272 100 C272 60 250 20 200 20 Z"/><ellipse cx="200" cy="98" rx="38" ry="48" fill="#F0E8F4" opacity="0.85"/>`,
  },
  sepatu: {
    from: "#F5EADF",
    to: "#E2C3A2",
    ink: "#A86F45",
    shape: `<g transform="translate(0 28)"><path d="M30 300 L30 230 C30 210 50 198 72 198 L150 198 C182 198 205 166 236 166 L268 166 C300 198 330 228 372 248 C394 260 400 280 400 300 Z"/><path d="M22 300 L400 300 L400 330 Q400 342 388 342 L34 342 Q22 342 22 330 Z" opacity="0.7"/></g>`,
  },
  tas: {
    from: "#EDE7DF",
    to: "#C9BBA9",
    ink: "#7A6650",
    shape: `<path d="M140 170 C140 60 260 60 260 170" fill="none" stroke-width="24" stroke="#7A6650"/><path d="M70 160 L330 160 L362 370 L38 370 Z"/><rect x="180" y="210" width="40" height="26" rx="6" fill="#EDE7DF" opacity="0.8"/>`,
  },
  aksesori: {
    from: "#E1F0EE",
    to: "#AED3CF",
    ink: "#4F8F88",
    shape: `<path d="M105 330 C105 180 295 180 295 330 Z"/><ellipse cx="200" cy="335" rx="185" ry="36"/><rect x="105" y="292" width="190" height="20" fill="#E1F0EE" opacity="0.6"/>`,
  },
};

export function categoryArtworkSvg(artwork: Artwork): string {
  const scale = 0.95;
  const centerX = CANVAS_WIDTH * 0.74;
  const left = centerX - 200 * scale;
  const top = 24;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${CANVAS_WIDTH}" height="${CANVAS_HEIGHT}" viewBox="0 0 ${CANVAS_WIDTH} ${CANVAS_HEIGHT}">
<defs><linearGradient id="bg" x1="0" y1="0" x2="0.35" y2="1"><stop offset="0" stop-color="${artwork.from}"/><stop offset="1" stop-color="${artwork.to}"/></linearGradient></defs>
<rect width="${CANVAS_WIDTH}" height="${CANVAS_HEIGHT}" fill="url(#bg)"/>
<circle cx="${centerX}" cy="${top + 190 * scale}" r="${215 * scale}" fill="#FFFFFF" opacity="0.28"/>
<ellipse cx="${centerX}" cy="${top + 372 * scale}" rx="${190 * scale}" ry="18" fill="#000000" opacity="0.12"/>
<g transform="translate(${left} ${top}) scale(${scale})" fill="${artwork.ink}">${artwork.shape}</g>
</svg>`;
}

export async function categoryArtworkImage(slug: string): Promise<Uint8Array | null> {
  const artwork = categoryArtwork[slug];
  if (!artwork) return null;
  const png = await sharp(Buffer.from(categoryArtworkSvg(artwork)))
    .png()
    .toBuffer();
  return new Uint8Array(png);
}
