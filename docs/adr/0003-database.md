# ADR 0003 — Keputusan database

Tanggal: 2026-12-09 · Status: diterima

## Role dan schema

1. `migrator` memiliki database dan menjalankan migration. `app_user` hanya DML (tanpa TRUNCATE, tanpa DDL).
2. Schema `pgboss` dimiliki `app_user`, karena pg-boss membuat dan mengubah tabelnya sendiri saat start.
3. Tabel `wallet_ledger_entries`, `admin_audit_logs`, `order_events`: trigger menolak UPDATE/DELETE dan hak UPDATE/DELETE/TRUNCATE dicabut dari `app_user`.
4. Setiap user baru otomatis mendapat baris `wallets` lewat trigger.

## Text search

1. `search_vector` memakai konfigurasi `simple` + fungsi `immutable_unaccent()`. Alasan: konfigurasi `indonesian` di PostgreSQL melakukan stemming yang kurang cocok untuk nama brand dan istilah fashion campuran Inggris–Indonesia. Pencarian typo ditangani `pg_trgm`.
2. Evaluasi ulang memakai data seed performa di Fase 2.

## Kolom tambahan di luar PRD

| Tabel | Kolom | Alasan |
|---|---|---|
| `conversations` | `last_digest_sent_at` | Batas 1 email digest per conversation per jam |
| `disputes` | `seller_responded_at` | Hitung batas respon seller |
| `disputes` | `return_courier_name` | Kurir retur tanpa enum |

## ID

UUID v7 dibuat di aplikasi (`Bun.randomUUIDv7`). Tabel tanpa default UUID di DB; SQL manual harus mengisi `id` (misalnya `gen_random_uuid()`).
