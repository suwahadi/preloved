import { fileURLToPath } from "node:url";
import sharp from "sharp";

type LetterCase = "upper" | "lower" | "keep";

type BrandArtwork = { background: string; ink: string; letterCase: LetterCase };

const CANVAS_SIZE = 600;
const TEXT_WIDTH = 400;
const TEXT_HEIGHT = 240;
const FONT_FAMILY = "Inter ExtraBold";
const FONT_FILE = fileURLToPath(new URL("./assets/inter-extrabold-latin.otf", import.meta.url));

function mark(background: string, ink: string, letterCase: LetterCase = "keep"): BrandArtwork {
  return { background, ink, letterCase };
}

const WHITE = "#FFFFFF";

export const brandArtwork: Record<string, BrandArtwork> = {
  uniqlo: mark("#E60012", WHITE, "upper"),
  zara: mark("#111111", WHITE, "upper"),
  "h-m": mark("#E50010", WHITE),
  nike: mark("#111111", WHITE, "upper"),
  adidas: mark("#1A1A1A", WHITE, "lower"),
  levis: mark("#C41230", WHITE),
  "pull-bear": mark("#262626", WHITE),
  bershka: mark("#E9E4DA", "#111111", "upper"),
  stradivarius: mark("#F2E6DA", "#5A3E2B"),
  mango: mark("#0D0D0D", WHITE, "upper"),
  "cotton-on": mark("#F4F1EC", "#111111"),
  gap: mark("#0B2A5B", WHITE, "upper"),
  converse: mark("#1C1C1C", WHITE, "upper"),
  vans: mark("#C8102E", WHITE, "upper"),
  "new-balance": mark("#CF0A2C", WHITE),
  puma: mark("#141414", WHITE, "upper"),
  reebok: mark("#1F2A5C", WHITE),
  dickies: mark("#C9A66B", "#2A1D0E"),
  carhartt: mark("#D58A1F", "#1F1A14", "upper"),
  "the-north-face": mark("#222222", WHITE),
  champion: mark("#0B3D91", WHITE),
  "polo-ralph-lauren": mark("#1B2A4A", WHITE),
  "tommy-hilfiger": mark("#0F2A5F", WHITE),
  lacoste: mark("#00573F", WHITE, "upper"),
  "calvin-klein": mark("#ECECEC", "#111111", "upper"),
  guess: mark("#B5121B", WHITE, "upper"),
  coach: mark("#5B3A29", WHITE, "upper"),
  "michael-kors": mark("#C7A86B", "#2A2016", "upper"),
  "kate-spade": mark("#151515", WHITE, "lower"),
  "charles-keith": mark("#D8C3A5", "#2B2118"),
  pedro: mark("#2B2B2B", WHITE, "upper"),
  gucci: mark("#0F4D2E", "#E9D9A6", "upper"),
  prada: mark("#101010", WHITE, "upper"),
  "louis-vuitton": mark("#5C3A21", "#E9D3A6", "upper"),
  chanel: mark("#000000", WHITE, "upper"),
  hermes: mark("#F37021", WHITE),
  balenciaga: mark("#050505", WHITE, "upper"),
  dior: mark("#E5E1DA", "#111111", "upper"),
  burberry: mark("#C8A97E", "#2B1F14", "upper"),
  supreme: mark("#ED1C24", WHITE),
  stussy: mark("#181818", WHITE),
  erigo: mark("#13294B", WHITE, "upper"),
  "roughneck-1991": mark("#2E2E2E", WHITE),
  eiger: mark("#D4001A", WHITE, "upper"),
  cottonink: mark("#F2EDE4", "#222222", "lower"),
  buttonscarves: mark("#F3D9D6", "#5C3A38"),
  zoya: mark("#E8DFF0", "#5B3E7A", "upper"),
  elzatta: mark("#0E6E64", WHITE),
  rabbani: mark("#0E5E3A", WHITE),
  "the-executive": mark("#1D1D1D", WHITE),
  hammer: mark("#2A3B4C", WHITE, "upper"),
  skechers: mark("#0047BA", WHITE, "upper"),
  asics: mark("#001E62", WHITE, "lower"),
  "onitsuka-tiger": mark("#F2C200", "#0F2341"),
  "dr-martens": mark("#FDD000", "#111111"),
  fila: mark("#002D62", WHITE, "upper"),
  muji: mark("#7F0019", WHITE, "upper"),
};

export function brandArtworkLabel(name: string, letterCase: LetterCase): string {
  if (letterCase === "upper") return name.toLocaleUpperCase("id-ID");
  if (letterCase === "lower") return name.toLocaleLowerCase("id-ID");
  return name;
}

function escapeMarkup(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function discSvg(artwork: BrandArtwork): string {
  const radius = CANVAS_SIZE / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${CANVAS_SIZE}" height="${CANVAS_SIZE}" viewBox="0 0 ${CANVAS_SIZE} ${CANVAS_SIZE}">
<circle cx="${radius}" cy="${radius}" r="${radius - 4}" fill="${artwork.background}" stroke="#000000" stroke-opacity="0.08" stroke-width="8"/>
</svg>`;
}

export async function brandArtworkImage(slug: string, name: string): Promise<Uint8Array | null> {
  const artwork = brandArtwork[slug];
  if (!artwork) return null;
  const label = escapeMarkup(brandArtworkLabel(name, artwork.letterCase));
  const text = await sharp({
    text: {
      text: `<span foreground="${artwork.ink}">${label}</span>`,
      font: FONT_FAMILY,
      fontfile: FONT_FILE,
      width: TEXT_WIDTH,
      height: TEXT_HEIGHT,
      align: "centre",
      wrap: "word",
      rgba: true,
    },
  })
    .png()
    .toBuffer();
  const png = await sharp(Buffer.from(discSvg(artwork)))
    .composite([{ input: text, gravity: "centre" }])
    .png()
    .toBuffer();
  return new Uint8Array(png);
}
