# BUILD-REPORT — token-radar-01 radar-3

Akun: **@katsumita-sachiko** · Kompetisi: **token-radar-01** (hadiah $1.325,
tutup 14 Des 2026 17:00 WIB / 10:00Z) · Repo:
`~/workspace/makefun/token-radar-01-radar3/` · Model build: XingChi
`gpt-6.1-sol` via Opencode, satu sesi utuh
(`ses_dc2d0a90bffemZJeQhsXtnDK7a`, 107 pesan, 609 parts).
Anchor: `makefun anchor 091dc855ac09e8fed8be59c8ddfeba8f356d7b90 round 34506501`.
Status repo: commit **`4668814`** (working tree bersih pada saat check final;
file laporan ini ditulis setelah check, belum di-commit).
**TIDAK ADA submit / challenge / attest.** Target submit v1 paling lambat 7 Des 2026.

Koreksi audit model: slope/intercept global pada laporan awal tertukar dengan
koefisien kategori Onchain Capital Allocator. Angka global yang direproduksi dari
kedua snapshot adalah 0,52227 / 3,02467. Hasil model terbaru dan validasi pooled
ada di [MODEL-FIX-REPORT.md](MODEL-FIX-REPORT.md); metrik lain di bawah adalah
catatan build awal, bukan hasil perbaikan terbaru.

## Board — kebersihan

- Baris board: **178** (40 watchlist + 138 clean below-floor).
- Watchlist: **40/40** (wajib, terpenuhi).
- Baris bertoken: **0** (dari 758 protokol snapshot: 416 bertoken, 342 tanpa
  token; 198 lolos aturan integrity penuh; 128 komparator bermcap positif).
- 20 clean above-floor non-watchlist disisihkan (tidak dipaksakan masuk).
- Farm plan: 8 langkah/baris, panjang langkah 122–204 karakter.
- Tidak ada baris kategori dikecualikan (Bridge / Liquid Staking / CEX) dan
  tidak ada nama wrapped/staked — kontaminasi repo lama (102 bertoken, 65
  kategori dikecualikan, 15 wrapped/staked) tidak terulang. Tidak ada
  `boardIssue()` pemaksa 300 baris.
- `vendor/makefun-board.ts` byte-identik starter
  (sha256 `9ca51b6e5cd84fe46cb0efa61e2ea99365a1fb0e21f2b75e6007f977f0dc326e`).

## Model & validasi (keyakinan internal; juri menilai 5 kriteria kualitatif)

- Valuasi log-log per kategori + shrinkage (bobot n/(n+18) × Sxx/(Sxx+1),
  fitted value dicap pada mcap latih maks $2.646.363.290; slope global
  0,52227, intercept 3,02467). Odds: regresi logistik L2 dari umur
  (tanpa leakage mcap/gecko/symbol). Implied value = nilai terfit × odds.
- Top 5 implied value: lightning-network **$11.888.318** (TVL $217.862.346,
  odds 0,560823); steakhouse-financial $7.200.581; veda $7.152.514;
  b14g $6.916.704; opentrade $6.584.683.
- Odds — held-out acak: AUC **0,6432**, Brier 0,164, P@40 0,325
  (37 positif / 165 baris uji). Walk-forward (cutoff 2026-02-02, 113 tanpa
  tanggal dikecualikan): AUC **0,838**, Brier 0,06, P@40 0,175
  (9 positif / 129 baris).
- Valuasi — median factor error ×**3,166** acak (28 baris uji) /
  ×**6,392** walk-forward (hanya 8 komparator).
- Noise controls (diharapkan gagal, dan gagal): odds AUC 0,4635 / 0,3111.
  **Valuasi TIDAK mengalahkan noise**: noise ×2,182 / ×4,719 vs model
  ×3,166 / ×6,392 — dashboard menampilkan kelemahan ini secara jujur
  (`valuation_beats_noise: false`). AUC acak odds 0,6432 juga di bawah
  aspirasi internal 0,70.

## Dashboard & dossier

- Sumber dashboard: app.css 14.979 + app.js 28.135 + index.html 492 =
  **43.606 byte** (cap teks dossier 65.536).
- `out/dossier.json`: **694.941 byte** (cap 1,5 MiB),
  sha256 `7b302d5b87ebfab8ff4103bd91e8607292c1aec615f4c7ee537a5cd40d1b43d3`.
- Teks dossier: **43.872 / 65.536 byte**, tanpa pemotongan; cocok byte-for-byte
  dengan hasil ulang `buildDossier`.
- `out/board.json`: 412.769 byte,
  sha256 `206807abed919584c591a154db875ab46f59b60a6b1bdf44e92aeaaa90f7af23`.
- `out/data.js`: 447.104 byte (di luar `dashboard/`, tidak dihitung ke teks
  dossier), sha256 `fef503597e77d5b63af07a6ce9623d51a43c047e9825917aba143d598494294a`.

## Screenshot (InstaBox bagusagent, Chromium headless 1440×900)

Mesin sudah suspended kembali. Ketiga PNG valid (CRC + IDAT terverifikasi),
1440×900, ≤512 KiB, berbeda satu sama lain dan dari semua screenshot starter.

| File | Ukuran | SHA-256 |
|---|---|---:|
| `screenshots/1-board.png` | 140.909 byte | `a072cb79baebb52a2f38ae76ac02484c88771d24242671f4fb3dfbebb0818a29` |
| `screenshots/2-detail.png` | 209.673 byte | `26779f1aa9ddd01cd0552fda9581b1d58666168fe00bae1d962a0ee24e5f45b9` |
| `screenshots/3-filtered.png` | 136.645 byte | `376e3f1c98639850bd7bbac5f39128bd684a5eda0325f07d0f0c502a48a6c389` |

Isi: board utama (178 baris), detail lightning-network (farm 8 langkah),
filter Lending (14 baris).

## Determinisme

- Staging 2× byte-identik (5 file dibandingkan).
- Run penuh 2× byte-identik (9 file dibandingkan): board.json, data.js,
  dan dossier.json sama persis antar run; staging == run penuh untuk file
  bersama.

## Bundle

Perintah:
`node <kit>/cli/makefun.mjs bundle --repo <radar3> --out /tmp/radar3-bundle.tar.gz --mcp none --harness opencode --provider xingchi --model gpt-6.1-sol --effort default`

- `/tmp/radar3-bundle.tar.gz`: **3.231.812 byte**,
  sha256 `e2d02d66b7407ee73d601a29e51dac7d933cff16135817856e2b120148fbad68`.
- Isi: 10 sesi (1 Opencode utuh — `sessions/opencode/opencode.db`,
  5.894.144 byte, SQLite valid, sha256
  `be9943c10a5744e275184d82e99d13b676de9269dc4496c6cbc55690629820c1` —
  1 sesi, 107 pesan, 8 user / 99 assistant, 609 parts; anchor, pekerjaan
  main.ts, perbaikan valuasi, proses screenshot, dan commit 4668814
  terverifikasi ada di dalamnya) + 9 sesi Muse terkait yang dikumpulkan
  otomatis + manifest + 3 context file.
- Log lengkap: `/tmp/radar3-bundle.log` (13.734 byte).
- Peringatan bundle: **0 usage rows** terlampir pada 9 sesi Muse
  (lihat Blocker di bawah). Redaksi menghapus 8 email, 1.402 home path,
  142 username, 9 credential sebelum packing.
- Catatan: run record bundle mencatat prompt "Ini" (dari sebuah sesi
  Muse-app); `transcripts_run_record` tetap lulus.

## Check final (4 Des 2026, kit level 95)

Perintah:
`node <kit>/cli/makefun.mjs check --kit <kit> --repo <radar3> --worktree --transcripts /tmp/radar3-bundle.tar.gz`

Hasil: **13 lulus, 1 gagal, 6 dilewati, 5 diperiksa saat submission.**
Verdict: `not ready: fix thinking_priced, then check again`.
Log lengkap: `/tmp/radar3-check-final.log` (11.419 byte).

Transcript checks (12): lulus — transcripts_present (10 sesi),
transcripts_recorded, thinking_wellformed (903 pesan, 419 hasil tool
terhubung, 2 panggilan tanpa hasil), thinking_in_window (798 timestamp),
**thinking_reproduces 69,5% (1.021/1.469 baris authored, 0 pasted; main.ts
34 authored lines)**, thinking_turns (320, min 5), thinking_revised
(app.js dari 4 pesan, main.ts dari 2), transcripts_run_record,
thinking_own_work (1.021 authored; 0 dari entri lain/unduhan).
Dilewati — thinking_committed (entry belum ditandatangani),
thinking_fresh (tidak ada beacon root GitHub).
**GAGAL — thinking_priced: 9 sesi Muse membawa 0 usage rows.**

Check lain: lulus — competition_open, snapshot (12 file, 598.477 byte),
license_osi (MIT), entrypoint (main.ts, node22). Dilewati — prerequisites,
strategy_note, committed_secret (tanpa --dotenv), thinking_on_task.
Saat submission — repo_public, repo_owner, repo_created_after_open,
commit_in_repo, duplicate_snapshot.

## Blocker & sisa kerja sebelum submit

1. **`thinking_priced` (satu-satunya kegagalan check).** BUKAN karena kit
   level 95. Perbaikan harus dilakukan agen top-level SETELAH run subagent
   ini selesai: jalankan SELECT usage dari muse.db dengan agent_id dari
   baris pertama tiap file sesi Muse di bundle (miliknya + tiap subagent),
   tulis apa adanya ke file, lalu bundle ulang dengan `--muse-usage <file>`
   (tidak perlu rebuild). Subagent tidak bisa melakukannya sendiri karena
   usage row-nya baru ditulis saat run-nya selesai. Agent_id subagent ini:
   `3c17623a-e6b0-4b7c-9513-f5886e1ea056` — Muse usage rows masih perlu
   dilampirkan.
2. **Kit level 95 vs situs level 97.** Tidak memblokir bundle/check
   (keduanya jalan). Pembaruan kit menunggu persetujuan pengguna; jangan
   unduh tanpa itu.
3. **Check saat submission** (belum bisa lulus lokal): repo harus publik di
   GitHub + commit ter-push; owner dibuktikan lewat login GitHub yang
   tertaut atau `.makefun/owner.json` berisi wallet akun; repo dibuat
   setelah 2026-11-14T10:00:00Z; file harus berbeda dari entri akun lain.
4. **gitleaks tidak terpasang** — redaksi transkrip hanya aturan bawaan kit;
   situs juga menjalankan gitleaks.
5. **Kelemahan model** (bukan gate): valuasi tidak mengalahkan noise;
   walk-forward valuasi hanya 8 komparator; odds AUC acak 0,6432.
