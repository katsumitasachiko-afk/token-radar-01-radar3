# MODEL-FIX-REPORT-3 — radar-3

Audit 3 Desember 2026 UTC, dari HEAD `f81fc1f`. Model produksi tetap
`225e886`; anchor `091dc855ac09e8fed8be59c8ddfeba8f356d7b90`, round
`34506501`. Snapshot kit-97: 758 protokol, `as_of=2026-11-14`, SHA-256
`42a71213519479f3a180cc5010cbbf6bd18a2447fa0ad29e4c5122b6c9184393`.

**Verdict: BELUM. Tidak ada adopsi; produksi `225e886` dipertahankan.**

Label broad yang diwajibkan memperbaiki makna target dan memungkinkan AUC acak
fresh **0,738539**, melampaui 0,70. Namun reference R1 yang di-refit pada label
dan split fresh yang sama mencapai **0,748934**; P@40 candidate **0,750** versus
reference **0,800**. k produksi tetap tidak stabil dan valuasi acak kalah tipis
dari baseline lima salt. Tambahan fitur kohort tidak memberi perbaikan fresh
terhadap reference. Gate ketat maupun pengecualian koordinator tidak terpenuhi.

Laporan dan [evidence terstruktur](MODEL-FIX-EVIDENCE-3.json) adalah hasil yang
di-commit. Semua script, spec, prediksi, dan diagnostik berada di `../.out-test/`.

## 1. Keputusan label dan sanity check independen

Label utama evaluasi R3 adalah **positif iff `gecko_id` ATAU `symbol` berupa
string non-empty setelah trim**. Tidak ada string kosong pada kedua field dalam
snapshot ini. Label mengukur asosiasi dengan token yang tercatat, bukan peluncuran
token pada masa depan. `mcap_usd` null tidak lagi diperlakukan sebagai bukti
ketiadaan token. Gecko-only hanya sensitivity pelaporan, bukan calon label utama.

| Kelompok snapshot | Baris | Gecko + symbol | Symbol-only | Gecko-only | Positif broad |
|---|---:|---:|---:|---:|---:|
| Positif lama: mcap non-null | 144 | 144 | 0 | 0 | 144 |
| Flipper: mcap null, identifier ada | 272 | 14 | 258 | 0 | 272 |
| Neither: mcap null, identifier absen | 342 | 0 | 0 | 0 | 0 |
| **Total** | **758** | **158** | **258** | **0** | **416 (54,881%)** |

Seluruh 144 positif lama punya Gecko; 16 market cap non-positive tetap positif
odds lama, tetapi tidak menjadi komparator valuasi. Komparator positif tetap 128.
Distribusi kategori flipper terbesar terverifikasi: Dexs **62**, Lending **44**,
Liquid Staking **29**. Neither: CEX **42**, Liquid Staking **38**, Risk Curators
**34**, Bridge **28**.

Board lama diperiksa kembali terhadap field **snapshot sumber**, bukan hanya
field board yang disalin: **178 baris, 0 Gecko, 0 symbol, 0 mcap non-null**;
watchlist **40/40**, dengan **0 flipper**. Jadi broad tidak menambah kontaminasi.

### Duplikasi identifier dan varian protokol

272 flipper memiliki **166 simbol unik**; **66** kelompok simbol berulang memuat
**172 baris (63,24%)**, atau 106 baris lebih banyak daripada satu per simbol.
Duplikasi maksimum lima: **AERO, FRAX, JUP, MET, SUN**, masing-masing 5 baris.
Kesamaan simbol adalah proxy asosiasi token, bukan bukti parent lineage; MET,
misalnya, memuat empat produk Meteora dan `metronome-synth`.

**Koreksi terhadap sanity check koordinator:** overlap dengan positif lama adalah
**14 baris flipper dalam 9 simbol unik**, bukan 14 simbol unik. Simbolnya AAVE
(4 baris), SUSHI (2), SWAP (2), B2, GT, HDX, PUMP, QI, QUICK (masing-masing 1).
Ke-14 Gecko flipper tidak overlap dengan Gecko positif lama.

Pada seluruh positif broad ada **301 simbol unik**; 72 kelompok berulang memuat
187/416 baris (44,95%), dengan 115 excess rows. Contoh nyata: `aave-v2` adalah
positif lama; `aave-horizon-rwa`, `aave-v1`, `aave-v3`, `aave-v4` adalah flipper,
semuanya simbol AAVE. Ini mendukung label asosiasi token, tetapi jumlah baris
bukan jumlah token independen.

Fresh random memiliki 17/67 positif test dengan simbol yang sudah ada di train;
fold A 26/89, fold B 33/73. Tidak ada Gecko test positif yang sama dengan train.
Sensitivity yang memberi bobot total satu per simbol positif dalam tiap test
menghasilkan AUC random candidate/reference **0,740666 / 0,751218**, dan
pair-weighted within-fold **0,616895 / 0,620127**. Kesimpulan tidak berubah.
Pembobotan ini tidak menghapus overlap keluarga antar train/test; generalisasi
ke keluarga token baru belum dibuktikan oleh desain split ini.

## 2. Diagnosis dengan label baru, sebelum evaluasi fresh

### Base rate per kohort

Semua kohort dihitung dari tanggal listing nyata; tanggal sama tidak dipisah.
Tabel quintile mencakup warm-up pertama, sedangkan Q1–Q4 test produksi adalah
quintile kedua sampai kelima di bawah.

| Kohort listing | n | Positif lama | Rate lama | Positif broad | Rate broad |
|---|---:|---:|---:|---:|---:|
| Quintile 1, sebelum 2023-07-04 | 129 | 39 | 30,23% | 101 | 78,29% |
| Quintile 2, sampai 2024-08-26 eksklusif | 128 | 27 | 21,09% | 84 | 65,63% |
| Quintile 3, sampai 2025-05-20 eksklusif | 127 | 17 | 13,39% | 59 | 46,46% |
| Quintile 4, sampai 2026-02-02 eksklusif | 132 | 14 | 10,61% | 45 | 34,09% |
| Quintile 5, mulai 2026-02-02 | 129 | 9 | 6,98% | 38 | 29,46% |
| T1, sebelum 2024-05-15 | 215 | 58 | 26,98% | 165 | 76,74% |
| T2, 2024-05-15 hingga sebelum 2025-08-07 | 215 | 26 | 12,09% | 89 | 41,40% |
| T3, mulai 2025-08-07 | 215 | 22 | 10,23% | 73 | 33,95% |

Gradien **tetap monoton menurun**, bahkan lebih besar secara selisih absolut
pada broad. Penggantian label memperbaiki noise definisi, tetapi tidak menghapus
efek umur/kohort. Pada 645 baris bertanggal broad positif 327 (50,70%); pada 113
baris tanpa tanggal positif 89 (78,76%), dibanding rate lama 16,43% / 33,63%.
Missingness tanggal tetap menunjukkan populasi berbeda; 113 baris itu dikeluarkan
dari seluruh fit dan test temporal.

### AUC univariat di dalam fold temporal lama

Median kategori dan imputasi dipelajari dari train masing-masing fold. Angka
di bawah adalah AUC ranking satu fitur; <0,5 berarti arah negatif.

| Fitur / label | Q1 | Q2 | Q3 | Q4 |
|---|---:|---:|---:|---:|
| Umur, lama | 0,550 | 0,403 | 0,387 | 0,760 |
| Umur, broad | 0,668 | 0,453 | 0,393 | 0,495 |
| ln TVL, lama | 0,418 | 0,430 | 0,581 | 0,681 |
| ln TVL, broad | 0,516 | 0,504 | 0,586 | 0,633 |
| TVL relatif kategori, lama | 0,471 | 0,390 | 0,481 | 0,716 |
| TVL relatif kategori, broad | 0,599 | 0,561 | 0,560 | 0,709 |
| Growth relatif kategori, lama | 0,435 | 0,526 | 0,410 | 0,229 |
| Growth relatif kategori, broad | 0,458 | 0,435 | 0,468 | 0,363 |
| Chain count, broad | 0,492 | 0,422 | 0,488 | 0,535 |
| TVL percentile kohort train, broad | 0,524 | 0,502 | 0,585 | 0,632 |

Pembalikan arah TVL absolut dan relatif kategori berkurang pada split lama;
growth relatif kini konsisten negatif. Umur, chain count, chain Ethereum/Solana,
dan raw growth masih berubah arah. Raw growth broad Q1–Q4 adalah
0,491 / 0,462 / 0,550 / 0,373; null diimputasi nol hanya untuk diagnosis raw ini.
Pada fresh A/B, TVL kembali membalik: ln TVL **0,476 / 0,635**, percentile TVL
**0,474 / 0,634**. TVL relatif kategori tetap positif **0,527 / 0,685**;
growth relatif negatif **0,412 / 0,438**, umur **0,570 / 0,556**.

### Reference R1 di-refit dan sensitivity Gecko-only pada split lama

Reference di sini adalah **resep full-fit R1 terkunci** (piecewise umur, TVL
relatif kategori, kategori, growth, chain count/identity, age×TVL, L2=0,1).
Ini berbeda dari produksi historis yang memilih resep per train lewat 405 kandidat.

| Label / prosedur pada split lama | Random AUC | Temporal pooled AUC | Pair-weighted within-fold AUC |
|---|---:|---:|---:|
| Lama, produksi historis | 0,672931 | 0,6283 | 0,510165 |
| Lama, reference full-fit terkunci | 0,707348 | 0,608317 | 0,578797 |
| **Broad, reference full-fit terkunci** | **0,834125** | **0,718447** | **0,648034** |
| Gecko-only, reference full-fit terkunci | 0,706292 | 0,591091 | 0,588471 |

Within-cohort membaik dengan broad pada resep/split lama yang sama, dari 0,578797
ke 0,648034; perbandingan ini lebih terkontrol daripada langsung membandingkan
dengan produksi lama 0,510165. Gecko-only jauh lebih dekat pada label mcap lama:
hasil memang sensitif terhadap definisi observasi token. Label broad tetap
dipakai sesuai keputusan koordinator.

## 3. Eksplorasi split lama dan frozen spec

Dicoba **27** varian terarah, seluruhnya pada hash97 dan empat fold expanding
quintile yang sudah terlihat: tiga L2 (.03/.1/.3) untuk resep dasar, ditambah
2 jenis kohort × 4 paket fitur × 3 L2. Kohort ialah tertile tanggal **train-only**
atau calendar year; paket fitur adalah percentile TVL; percentile+growth relatif;
z-score TVL+growth+umur relatif; serta percentile+TVL relatif+growth+umur relatif.
Kategori dan seluruh fitur R1 tetap ada. Tidak ada grid 405 baru.

| Varian broad, hanya eksplorasi lama | Random AUC | P@40 | Within-fold AUC |
|---|---:|---:|---:|
| Reference R1, L2=.1 | 0,834125 | 0,925 | 0,648034 |
| Dasar R1, L2=.03 | 0,831749 | 0,925 | 0,653935 |
| **+ TVL percentile tertile train, L2=.03** | **0,831007** | **0,925** | **0,655195** |
| + TVL percentile calendar year, L2=.03 | 0,832789 | 0,925 | 0,654665 |
| + percentile/growth tertile, L2=.03 | 0,830710 | 0,925 | 0,647238 |
| + z-score/growth/umur tertile, L2=.1 | 0,832195 | 0,925 | 0,625622 |

Tidak ada kandidat fitur kohort yang lolos screen random AUC ≥ reference lama.
Fallback eksplorasi memilih within-fold tertinggi, dengan regresi random kecil
yang dinyatakan terbuka. Kenaikan within dari .648034 ke .655195 sebagian besar
berasal dari L2: menambah percentile pada dasar L2=.03 hanya memberi +.001260.
Skor lama bukan konfirmasi performa kandidat.

Spec ditulis sebelum run fresh: `../.out-test/FROZEN-SPEC-R3.md`, **9.496 byte**,
SHA-256 **`71d5a7b60c67971451fce12b4cc976091a4b7ab70d499c0ac84ee737d633ac41`**.
mtime spec 22:11:28.578Z, manifest freeze 22:13:39.858Z, penanda evaluasi
22:13:53.577Z pada 3 Desember 2026. Hash spec dan kedua source eksekusi diperiksa
lagi sesudah evaluasi; tidak ada perubahan spec, bug correction, atau re-freeze.

Candidate frozen memakai resep R1 lengkap di atas **+ satu fitur percentile TVL
dalam tertile tanggal train**, L2 **0,03**. Batas fitur kohort dihitung ulang pada
tanggal train, bukan memakai batas tertile test. Percentile ialah
`(count_train_cohort(<lnTVL)+0.5*count_train_cohort(=lnTVL))/n_train_cohort`.
Tanggal test lebih baru masuk bucket train paling akhir; missing date punya
bucket sendiri; bucket kosong memakai distribusi train global. Standardisasi,
imputasi, median kategori, batas kohort, dan ECDF semuanya train-only.
Solver Newton/IRLS + Cholesky produksi tetap, maksimum 30 iterasi, toleransi
1e-7, intercept tidak dipenalti. Semua formula lengkap ada dalam spec/evidence.

**Aturan k valuasi produksi R1 dipertahankan persis**, tanpa global-k override:
grid `[0,.1,.25,.4,.5,.65,.8,1]`, minimum median factor error inner pooled;
LOO untuk full/random dan expanding listing-date dalam comparator train untuk
temporal. Kurva kategori, mean log mcap, dan cap dipelajari ulang setiap inner
train. Usaha membekukan k global tidak diklaim pada ronde ini. Probe pada split
lama yang memutasi semua 165 test labels/predictors tetap menghasilkan fitur
train, preprocessing, serta koefisien candidate identik.

## 4. Evaluasi fresh tepat satu run

Perintah tunggal dari repo:

```bash
node ../.out-test/r3-fresh-once.mjs 71d5a7b60c67971451fce12b4cc976091a4b7ab70d499c0ac84ee737d633ac41
```

Evaluator membuat file penanda dengan mode eksklusif `wx` sebelum fit pertama,
menolak marker/hasil yang sudah ada, dan mencatat `evaluation_runs=1`,
`completed_once=true`. Sensitivity Gecko, alternatif selector **train-only**,
serta seluruh grid k **pelaporan saja** sudah dideklarasikan dalam spec dan
dijalankan dalam run yang sama. Tidak ada pemilihan setelah hasil fresh dibaca.

| Split | Train / test | Positif broad train / test | Audit tanggal |
|---|---:|---:|---|
| Random `hash32(slug,0x9a3c)%5===0` | 635 / 123 | 349 / 67 | Split hash; bukan stratified |
| A: T1 → T2 | 215 / 215 | 165 / 89 | max train 2024-05-14 < min test 2024-05-15 |
| B: T1+T2 → T3 | 430 / 215 | 254 / 73 | max train 2025-07-29 < min test 2025-08-07 |

Overlap train/test dan train masa depan temporal sama-sama nol. Pooled test
430 baris unik dengan 162 positif; T1 hanya warm-up, 113 undated dikecualikan.
`0x5eed` tidak dievaluasi ulang. Random test 123, bukan angka ekspektasi 20%
yang dipaksakan. Batas tertile temporal mengikuti koreksi R2 bagian 7.

### Odds broad, perbandingan fresh like-for-like

| Test / fit | AUC | Brier | P@40 | Positif / test |
|---|---:|---:|---:|---:|
| Random candidate | **0,738539** | **0,209300** | **0,750** | 67 / 123 |
| Random reference R1 | 0,748934 | 0,203739 | 0,800 | 67 / 123 |
| Random constant train base rate | 0,500000 | 0,248024 | 0,500 | 67 / 123 |
| A candidate | **0,584180** | 0,296965 | 0,450 | 89 / 215 |
| A reference R1 | 0,588728 | 0,289366 | 0,450 | 89 / 215 |
| B candidate | **0,665348** | 0,245095 | 0,550 | 73 / 215 |
| B reference R1 | 0,667278 | 0,232311 | 0,575 | 73 / 215 |
| Expanding pooled candidate | **0,612862** | **0,271030** | **0,450** | 162 / 430 |
| Expanding pooled reference R1 | 0,612931 | 0,260838 | 0,450 | 162 / 430 |
| Expanding pooled fold-specific constant | 0,539617 | 0,327442 | 0,350 | 162 / 430 |

Constant menggunakan rate **train**, bukan rate test. Tie P@40 dipecahkan dengan
slug leksikal; random tie-breaking mempunyai expected P@40 0,544715 untuk random
dan 0,376744 untuk pooled, sehingga P@40 constant leksikal bukan ranking informatif.
Constant pooled dapat AUC >.5 karena tiap fold punya rate train berbeda.
Brier candidate lebih baik daripada constant, tetapi lebih buruk daripada
reference pada random, kedua fold, dan pooled. Brier pooled .2710 juga menunjukkan
kalibrasi yang belum baik saat base rate bergeser; mengalahkan constant train
yang bergeser tidak membuktikan kalibrasi absolut baik.

Pair-weighted within-fold AUC fresh candidate **0,623170**, reference **0,626460**:
delta **-0,003290**. Nilai candidate lebih tinggi daripada .510165 historis, tetapi
label dan fold berbeda; klaim peningkatan karena fitur kohort tidak didukung.
Bootstrap deskriptif 1.000 resample baris di dalam tiap fold memberi CI95 candidate
**[0,569612; 0,677415]**, reference **[0,573291; 0,679826]**, dan delta
**[-0,008734; +0,002272]**. Delta random candidate-reference -0,010394 mempunyai
CI95 **[-0,025689; +0,002910]**. Interval ini tidak menghapus dependensi keluarga
token dan tidak menjadi alasan untuk mengabaikan gate.

### Valuasi dan stabilitas k

Target valuasi tetap market cap positif; perubahan label odds tidak menambah
observasi market cap. Candidate dan reference memakai prosedur valuasi yang sama.

| Test | Comparator train / test | k | Median factor error | Geometric mean train | Five-salt average | Beats kedua |
|---|---:|---:|---:|---:|---:|---|
| Random fresh | 104 / 24 | 1 | **×4,691492** | ×4,819688 | ×4,687933 | **false** |
| A | 51 / 25 | 0,1 | ×3,516695 | ×3,446791 | ×3,363116 | false |
| B | 76 / 19 | 0,65 | ×4,588191 | ×4,598575 | ×4,871536 | true |
| Expanding pooled | 44 test unik | per fold | **×3,688991** | ×3,897649 | ×3,750710 | **true** |

Random gagal lima-salt dengan selisih kecil **+0,003559** factor error; aturan
beats tetap strict pada angka tidak dibulatkan. Pooled bukan rata-rata median
fold: semua error comparator test dipool sekali, begitu pula per salt sebelum
lima median dirata-ratakan. Count train 51+76=127 adalah penggunaan per fit,
bukan 127 comparator train unik.

| Fit | Metode produksi | Prediksi inner | k produksi | Alternatif desain train-only |
|---|---|---:|---:|---:|
| Full | LOO | 128 | **0,1** | — |
| Random fresh | LOO | 104 | **1** | Expanding: 0,8 |
| A | Expanding comparator-train | 41 | **0,1** | LOO: 1 |
| B | Expanding comparator-train | 61 | **0,65** | LOO: 1 |

Rentang full/random/A/B mencakup **enam langkah grid**, jauh di atas satu.
Alternatif inner pun tidak seragam: A berubah dari .1 menjadi 1. Jadi stabilitas
k **gagal**, bukan dinyatakan lulus hanya karena prosedurnya tetap.

Sensitivity outer berikut sudah dibekukan untuk pelaporan, **bukan pemilihan k**:

| Fixed k pelaporan | Random fresh | Expanding pooled |
|---:|---:|---:|
| 0 | ×4,819688 | ×3,897649 |
| 0,1 | ×4,861174 | ×3,688991 |
| 0,25 | ×4,886188 | ×3,190489 |
| 0,4 | ×4,802820 | ×2,753093 |
| 0,5 | ×4,552957 | ×2,885935 |
| 0,65 | ×4,447670 | ×3,080261 |
| 0,8 | ×4,378264 | ×2,989382 |
| 1 | ×4,691492 | ×3,266279 |

Beberapa fixed k mengalahkan kedua baseline pada kedua desain, tetapi memilihnya
sekarang akan memakai test untuk seleksi. Hasil tersebut tidak menggantikan hasil
prosedur frozen dan tidak digunakan untuk adopsi.

### Sensitivity Gecko-only, reporting-only

| Test Gecko-only | Candidate AUC | Reference AUC | Candidate Brier | Candidate / reference P@40 |
|---|---:|---:|---:|---:|
| Random, 33/123 positif | 0,730303 | 0,730303 | 0,173868 | 0,475 / 0,450 |
| A, 28/215 positif | 0,666921 | 0,651833 | 0,108526 | 0,175 / 0,175 |
| B, 23/215 positif | 0,732790 | 0,777174 | 0,096522 | 0,200 / 0,275 |
| Pooled, 51/430 positif | 0,678152 | 0,680428 | 0,102524 | 0,150 / 0,175 |

Within-fold Gecko candidate/reference **0,697058 / 0,709179**. Kesimpulan bergantung
pada label dan desain: Gecko-only tidak selalu menghasilkan AUC lebih rendah
daripada broad pada fresh temporal. Tambahan fitur kohort tetap tidak unggul
within-fold atas reference dan kegagalan valuasi/k tetap sama. Ini tidak memberi
alasan untuk menyeleksi ulang label utama.

## 5. Tabel sejarah dengan label dan populasi yang jelas

Kolom historis **bukan** benchmark label yang sama dengan R3. R1 historis memakai
inner selector odds; reference fresh memakai resep full-fit R1 yang dikunci.

| Metrik | Produksi R1, label **mcap lama**, split lama | R3 candidate, label **broad**, fresh | R1 reference, label **broad**, fresh |
|---|---:|---:|---:|
| Random positif / test | 37 / 165 | 67 / 123 | 67 / 123 |
| Random AUC | 0,6729 | 0,738539 | 0,748934 |
| Random Brier | 0,1652 | 0,209300 | 0,203739 |
| Random P@40 | 0,350 | 0,750 | 0,800 |
| Temporal test / positif | 516 / 67, 4 quintile | 430 / 162, 2 expanding | 430 / 162, 2 expanding |
| Temporal pooled AUC | 0,6283 | 0,612862 | 0,612931 |
| Temporal pooled Brier | 0,1121 | 0,271030 | 0,260838 |
| Temporal pooled P@40 | 0,250 | 0,450 | 0,450 |
| Pair-weighted within-fold AUC | 0,510165 | 0,623170 | 0,626460 |
| Valuasi random, target mcap positif | ×2,614 (28 comparator), beats true | ×4,691492 (24), beats false | sama prosedur R3 |
| Valuasi pooled, target mcap positif | ×2,242 (61 comparator), beats true | ×3,688991 (44), beats true | sama prosedur R3 |
| k full / random / temporal | .1 / .65 / .5,.5,.65,.25 | .1 / 1 / .1,.65 | sama prosedur R3 |

Brier .2093 versus .1652, dan P@40 .750 versus .350, tidak boleh dibaca sebagai
perbaikan/kemunduran kalibrasi atau ranking pada target identik. Pembanding
adopsi adalah reference broad dan constant pada test fresh yang sama di bagian 4.

## 6. Gate dan keputusan adopsi

| Bar | Hasil broad fresh |
|---|---|
| 1. Random AUC ≥.70 | **Lulus**, .738539 |
| 2. Semua expanding AUC ≥.5 | **Lulus**, A .584180 / B .665348 |
| 3. k ≤1 langkah grid atau global defensible | **Gagal**, .1 / 1 / .1 / .65; enam langkah, tanpa usulan global baru |
| 4a. Valuasi beats kedua baseline pada random + pooled | **Gagal**, random false / pooled true |
| 4b. Brier lebih baik dari constant | **Lulus**, random .209300 < .248024; pooled .271030 < .327442 |
| 4c. P@40 lebih baik dari reference fresh | **Gagal**, random .750 < .800; pooled .450 = .450 |
| 5. Within-cohort membaik, diskusi jujur | Naik terhadap sejarah beda label/fold .510165, tetapi .623170 < same-split broad reference .626460 |

Pengecualian minimal juga **gagal**: AUC random di bawah reference fresh,
valuasi random tidak beats, dan within-fold tidak memperbaiki reference broad.
Tidak ada dasar untuk mengklaim BERES atau memakai pengecualian adopsi.

## 7. Verifikasi artefak dan batas hasil

`lib/model.ts`, `main.ts`, verifier, dashboard, screenshot dan AGENTS dibandingkan
byte-for-byte dengan `git show 225e886:<file>` dan identik. Seluruh sembilan file
di `out/` identik dengan hasil dua build staging; produksi tidak ditulis ulang.
Verifikasi ulang dilakukan dengan perintah build yang diwajibkan, dua kali:

```bash
node main.ts --input ../token-radar-01-kit-97/input/snapshot.json --output ../.out-test
node scripts/verify-build.mjs --output ../.out-test --record ../.out-test/r3-production-build-run1.json
node main.ts --input ../token-radar-01-kit-97/input/snapshot.json --output ../.out-test
node scripts/verify-build.mjs --output ../.out-test --record ../.out-test/r3-production-build-run2.json --compare ../.out-test/r3-production-build-run1.json
```

Hasil: **9 file byte-identik**, board **178**, token **0**, watchlist **40/40**,
browser default refit cocok untuk 178/178 baris, self-check 12/12. Dashboard
**46.700 byte**, teks dossier **46.966 byte**. PNG lama tetap valid 1440×900 dan
<512 KiB. Tidak ada render baru; InstaBox tidak diakses karena tidak ada adopsi.

Audit terpisah menghitung AUC/Brier/P@40 dengan loop pasangan independen dari
prediksi tersimpan, merekonstruksi probabilitas dari koefisien tersimpan tanpa
refit, dan memverifikasi pooling error valuasi per salt. Semua cocok. File spec
dan seluruh input eksekusi frozen tetap sama. Tidak ada evaluasi fresh ulang.

| Artefak | SHA-256 |
|---|---|
| Fresh results | `b488dbbfbfe40840aadba34ca066b2f65bf1ff3721bbe8d8afbb3853fc2c8d07` |
| Fresh predictions | `afc20410533eb98311104ec57d3ff8567b6f590199c266db7887de4227575bd8` |
| `lib/model.ts` | `48805c5ef90645f6e77adc790ddbb162b89038d7dfc714e748919c151d56d6bd` |
| `out/board.json` | `798c9c5beeced651a87b11a3977af36486b0754421188747d98e2245ca204cbb` |
| `out/data.js` | `a1aaa1340f1674236c7867a4d009da2acb4ca981411afed0e8904ca070801a51` |
| `out/dossier.json` | `372d729a5148121295266e309e1884d8db44e117600b2ee1a5c1e481755a3136` |

R3 memperlihatkan bahwa label broad punya sinyal yang dapat dipelajari, tetapi
tambahan fitur kohort yang dicoba belum menambah daya pisah di luar reference.
Plafon **teramati**, bukan teoretis, adalah random .7385 candidate / .7489 reference,
within-cohort .6232 / .6265, dengan shift kohort besar dan valuasi random sekitar
×4,69 pada hanya 24 comparator. Kestabilan selector valuasi masih menjadi kendala.

Fresh di sini berarti desain satu-run yang diminta setelah freeze; batas temporal
sudah pernah terlihat di R2 dengan label lama, dan seluruh protokol snapshot
sudah muncul dalam split eksplorasi lain. Ini bukan sampel protokol baru yang
independen. Fitur TVL/growth/chain adalah nilai as-of snapshot, sehingga expanding
listing-date merupakan uji transfer antarkohort, bukan backtest fitur historis.
Missing parent lineage, simbol homonim, label non-empty yang belum memverifikasi
token secara eksternal, dan ketergantungan keluarga tetap membatasi interpretasi.

Tidak ada submit, challenge/attest, bundle, kit check, kit init, push, perubahan
remote GitHub, atau perubahan konfigurasi Opencode pada ronde ini. Commit lokal
hanya menambahkan laporan ini dan evidence R3. **BELUM; model produksi tetap
`225e886`.**
