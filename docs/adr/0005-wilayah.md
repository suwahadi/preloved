# ADR 0005 — Data wilayah

Tanggal: 2026-12-09 · Status: diterima

1. Sumber: kode wilayah Kepmendagri 2025 dari repositori `cahyadsn/wilayah` (lisensi MIT). 38 provinsi, 514 kota/kabupaten. File: `apps/api/src/db/seed-data/regions.json`.
2. Nama kota disimpan tanpa awalan "Kabupaten"/"Kota". Kolom `type` berisi `kabupaten` atau `kota`.
3. Tampilan: kota memakai nama saja ("Bandung"), kabupaten memakai "Kab. Bandung" (`formatCityName` di `packages/shared`). API mengirim `display_name`.
4. Seed idempotent (upsert by code), aman dijalankan ulang saat data Kemendagri diperbarui.
