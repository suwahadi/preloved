# ADR 0018: Keputusan dari review keamanan Rilis 1

## Konteks

Review keamanan terhadap PRD bagian 14 dan 27.1 (`docs/security-review.md`) menemukan beberapa celah. Beberapa perbaikan butuh pilihan detail yang tidak tertulis di PRD.

## Keputusan

1. **Ganti password**: semua session user dicabut, lalu API membuat session baru untuk perangkat yang sedang dipakai dan mengganti cookie `sid`. User tidak perlu login ulang di perangkat itu.
2. **Batas withdrawal 5/hari**: hanya withdrawal yang berhasil dibuat yang dihitung. Request yang gagal validasi dan replay idempotency tidak dihitung. Response 429 memakai `Retry-After` 1 hari.
3. **Batas view 60/menit per IP**: view di atas batas diabaikan tanpa error. Endpoint view tetap mengembalikan 200 dengan `counted: false`, sama seperti view dari bot atau pemilik, agar client tidak perlu logika khusus.
4. **Batas checkout**: diubah dari 20 ke 10 per jam, sesuai PRD 14.6.
5. **Enkripsi ulang rekening**: job `bank.reencrypt` berjalan setiap hari 04:45 WIB, dengan batch 200 baris dan `FOR UPDATE SKIP LOCKED`. CLI `src/cli/bank-reencrypt.ts` untuk menjalankan segera setelah rotasi. Versi kunci lama baru boleh dihapus setelah hasil menunjukkan 0 rekening dan 0 snapshot.
6. **`device_id` Max-Age 400 hari**: PRD meminta 2 tahun, tetapi Chrome dan browser lain membatasi umur cookie maksimal 400 hari. Nilai lebih besar dipotong oleh browser.
7. **Test otorisasi otomatis**: test membaca dokumen OpenAPI. Route tulis publik harus terdaftar di allowlist eksplisit di test.

## Konsekuensi

- Rate limit tetap in-memory (ADR terkait R7). Restart API mengosongkan hitungan.
- Menambah route tulis publik baru mewajibkan update allowlist di `tests/integration/openapi.test.ts`.
- Cek ownership lintas user tetap di test per modul, bukan di test generik.
