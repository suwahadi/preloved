import { describe, expect, test } from "bun:test";
import {
  dimensionIssue,
  fileSizeIssue,
  fileTypeIssue,
  fittedSize,
  IMAGE_MAX_BYTES,
  jpegFileName,
  splitByRoom,
} from "../lib/upload";

describe("image upload checks", () => {
  test("accepts JPG, PNG, and WebP and names the file when the type is wrong", () => {
    for (const type of ["image/jpeg", "image/png", "image/webp"]) {
      expect(fileTypeIssue({ name: "a", type, size: 1 })).toBeNull();
    }
    expect(fileTypeIssue({ name: "foto.heic", type: "image/heic", size: 1 })).toBe(
      "foto.heic: format tidak didukung. Pakai JPG, PNG, atau WebP.",
    );
  });

  test("rejects empty files and files above the limit", () => {
    expect(fileSizeIssue({ name: "ok.jpg", type: "image/jpeg", size: IMAGE_MAX_BYTES })).toBeNull();
    expect(fileSizeIssue({ name: "besar.jpg", type: "image/jpeg", size: IMAGE_MAX_BYTES + 1 })).toBe(
      "besar.jpg: ukuran lebih dari 10 MB.",
    );
    expect(fileSizeIssue({ name: "kosong.jpg", type: "image/jpeg", size: 0 })).toBe(
      "kosong.jpg: file tidak bisa dibaca. Coba file lain.",
    );
  });

  test("follows the server rules for small and extreme images", () => {
    expect(dimensionIssue("ok.jpg", 300, 1200)).toBeNull();
    expect(dimensionIssue("kecil.jpg", 299, 800)).toBe(
      "kecil.jpg: gambar minimal 300 piksel di setiap sisi.",
    );
    expect(dimensionIssue("panjang.jpg", 300, 1201)).toBe(
      "panjang.jpg: rasio gambar terlalu ekstrem. Maksimal 1:4.",
    );
  });
});

describe("fittedSize", () => {
  test("keeps images up to 2000 px and shrinks the longest side to 2000 px", () => {
    expect(fittedSize(2000, 1500)).toEqual({ width: 2000, height: 1500, resized: false });
    expect(fittedSize(4000, 3000)).toEqual({ width: 2000, height: 1500, resized: true });
    expect(fittedSize(1080, 4032)).toEqual({ width: 536, height: 2000, resized: true });
  });
});

describe("file helpers", () => {
  test("jpegFileName swaps the extension", () => {
    expect(jpegFileName("IMG_001.PNG")).toBe("IMG_001.jpg");
    expect(jpegFileName("tanpa-ekstensi")).toBe("tanpa-ekstensi.jpg");
    expect(jpegFileName(".png")).toBe("foto.jpg");
  });

  test("splitByRoom reports how many files did not fit", () => {
    expect(splitByRoom([1, 2, 3, 4], 3)).toEqual({ accepted: [1, 2, 3], skipped: 1 });
    expect(splitByRoom([1, 2], 5)).toEqual({ accepted: [1, 2], skipped: 0 });
    expect(splitByRoom([1, 2], -1)).toEqual({ accepted: [], skipped: 2 });
  });
});
