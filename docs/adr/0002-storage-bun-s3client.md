# ADR 0002 — Driver S3: Bun `S3Client`

Tanggal: 2026-12-09 · Status: diterima

## Keputusan

1. `ObjectStorage` diimplementasikan dengan `Bun.S3Client` (bawaan Bun, tanpa AWS SDK). Konfigurasi hanya dari env (`S3_*`). Path-style dipakai untuk SeaweedFS.
2. `Bun.S3Client.write` tidak punya opsi `Cache-Control`. Header cache publik (`public, max-age=31536000, immutable`) dipasang oleh Caddy di domain `cdn`. File privat dilayani API dengan `private, no-store`.
3. Test integrasi memakai `MemoryObjectStorage` lewat `setStorage()`. Uji kompatibilitas nyata dengan SeaweedFS dilakukan di Fase 2 (media pipeline) memakai Compose dev.

## Konsekuensi

Pindah provider (R2, S3, Wasabi) cukup ganti env. Jika suatu saat butuh fitur S3 yang tidak ada di Bun, ganti implementasi ke AWS SDK v3 tanpa mengubah interface.
