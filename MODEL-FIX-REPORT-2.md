# MODEL-FIX-REPORT-2 — radar-3

Audit ronde 2, 4 Desember 2026 UTC, dari commit dasar `225e886`.
Anchor tetap `091dc855ac09e8fed8be59c8ddfeba8f356d7b90`, round `34506501`.
Snapshot yang dipakai tetap kit-97: 758 protokol, 40 watchlist, `as_of=2026-11-14`.

## Verdict

**BELUM — model produksi `225e886` dipertahankan apa adanya.**

Diagnosis menemukan sumber kuat untuk kelemahan odds: base rate dan distribusi fitur
bergeser tajam antar cohort listing, sedangkan pooled AUC terutama mendapat pasangan
positif-negatif lintas cohort. Usaha terarah pada split lama memperbaiki beberapa
angka, tetapi tidak stabil. Setelah frozen spec ditulis, evaluasi fresh dilakukan tepat
satu kali pada random split `0x5eed` dan tiga tertile listing-date. Kandidat baru gagal
gate random AUC dan gagal beats valuasi fresh; karena itu tidak ada adopsi ke
`lib/model.ts`, dashboard, dossier, atau screenshot.

Perubahan yang di-commit hanya laporan dan evidence ronde 2. Script diagnostik,
explorasi, frozen spec, dan hasil evaluasi disimpan di `../.out-test/` sesuai
konvensi.

## 1. Diagnosis

### 1.1 Pergeseran cohort temporal

Angka berikut memakai umur `as_of snapshot`, bukan umur pada tanggal fold. `ln TVL`
adalah `ln(max(1,tvl_usd))`; chain count dan change memakai nilai snapshot.

| Cohort test | Baris | Positif | Base rate | Umur median hari | ln TVL median | change_7d median | chain count median |
|---|---:|---:|---:|---:|---:|---:|---:|
| Quintile 1 | 128 | 27 | 21,09% | 985 | 17,055 | -9,858 | 1 |
| Quintile 2 | 127 | 17 | 13,39% | 691 | 17,697 | -8,471 | 1 |
| Quintile 3 | 132 | 14 | 10,61% | 415 | 17,352 | -6,101 | 1 |
| Quintile 4 | 129 | 9 | 6,98% | 127 | 17,160 | -2,411 | 1 |
| Random hash-97 test | 165 | 37 | 22,42% | 695 | 17,445 | -8,018 | 1 |

Base rate turun monoton 21,09% → 6,98% ketika cohort listing makin baru. Umur
turut turun 985 → 127 hari, sedangkan change_7d menjadi makin tidak negatif
(-9,858 → -2,411). TVL tidak bergeser monoton, tetapi cohort 2 memiliki median
tertinggi. Ini mendukung bahwa umur adalah proxy cohort, bukan hanya sinyal
within-cohort.

Chain mix juga berubah. Lima chain terbanyak pada tiap cohort adalah:

| Cohort | Ethereum | Arbitrum | Binance | Base | Solana |
|---|---:|---:|---:|---:|---:|
| Quintile 1 | 64/128 (50,0%) | 34 (26,6%) | 31 (24,2%) | 29 (22,7%) | 23 (18,0%) |
| Quintile 2 | 68/127 (53,5%) | 31 (24,4%) | 33 (26,0%) | 27 (21,3%) | 30 (23,6%) |
| Quintile 3 | 65/132 (49,2%) | 27 (20,5%) | 28 (21,2%) | 32 (24,2%) | 37 (28,0%) |
| Quintile 4 | 62/129 (48,1%) | 19 (14,7%) | 15 (11,6%) | 20 (15,5%) | 23 (17,8%) |

Token-rate kategori juga tidak stasioner. Contoh kategori dengan sedikitnya lima
baris pada cohort masing-masing:

| Kategori | Q1 | Q2 | Q3 | Q4 | Random test |
|---|---:|---:|---:|---:|---:|
| Dexs | 4/14 = 28,6% | 0/16 = 0% | 0/9 = 0% | 1/22 = 4,5% | 2/19 = 10,5% |
| Lending | 2/14 = 14,3% | 1/6 = 16,7% | 2/17 = 11,8% | 0/9 = 0% | 2/15 = 13,3% |
| RWA | 3/7 = 42,9% | 3/9 = 33,3% | 2/7 = 28,6% | 1/7 = 14,3% | 2/11 = 18,2% |
| Yield | 3/5 = 60,0% | 1/7 = 14,3% | 0/8 = 0% | 2/10 = 20,0% | 5/12 = 41,7% |
| Basis Trading | 0/3 = 0% | 2/5 = 40,0% | 5/9 = 55,6% | 1/4 = 25,0% | 2/3 = 66,7% |
| Risk Curators | — | — | 0/17 = 0% | 0/21 = 0% | 0/7 = 0% |

Tabel lengkap semua kategori, chain, distribusi kuartil, dan count ada di
`../.out-test/r2-diagnostics.json`.

### 1.2 AUC univariat dan pembalikan tanda

Berikut AUC univariat pada split yang sama; nilai < 0,5 berarti arah ranking
berlawanan dengan label pada cohort itu.

| Fitur | Q1 | Q2 | Q3 | Q4 | Random |
|---|---:|---:|---:|---:|---:|
| Umur hari as-of | 0,550 | 0,403 | 0,387 | 0,760 | 0,622 |
| ln TVL | 0,418 | 0,430 | 0,581 | 0,681 | 0,411 |
| TVL relatif kategori | 0,471 | 0,390 | 0,481 | 0,716 | 0,469 |
| change_7d | 0,484 | 0,541 | 0,561 | 0,321 | 0,481 |
| chain count | 0,464 | 0,489 | 0,524 | 0,582 | 0,573 |
| chain Ethereum | 0,535 | 0,530 | 0,624 | 0,600 | 0,579 |
| chain Solana | 0,410 | 0,533 | 0,503 | 0,464 | 0,510 |
| chain Arbitrum | 0,472 | 0,529 | 0,545 | 0,481 | 0,557 |
| chain Base | 0,497 | 0,479 | 0,524 | 0,536 | 0,510 |
| chain Binance | 0,464 | 0,418 | 0,581 | 0,557 | 0,526 |
| kategori Dexs | 0,525 | 0,427 | 0,462 | 0,468 | 0,461 |
| kategori Lending | 0,478 | 0,507 | 0,508 | 0,463 | 0,476 |
| kategori RWA | 0,536 | 0,561 | 0,550 | 0,531 | 0,492 |
| kategori Yield | 0,546 | 0,502 | 0,466 | 0,578 | 0,540 |
| kategori Basis Trading | 0,485 | 0,545 | 0,662 | 0,543 | 0,523 |

Exhaustive AUC tiap chain dan tiap kategori disimpan di artefak diagnostik.
Fitur utama yang membalik tanda antar split adalah umur, ln TVL, TVL relatif,
growth, chain count, Arbitrum, Base, Binance, Solana, Polygon, serta kategori
Dexs, Lending, RWA, Yield, dan Basis Trading. Ethereum satu-satunya chain utama
yang tetap di atas 0,5 pada kelima split (0,535 / 0,530 / 0,624 / 0,600 / 0,579).

### 1.3 Simpson/pooled dan implikasi temporal

Refit resep ronde 1 pada empat fold lama menghasilkan:

- AUC in-sample full data: **0,7630**; AUC train random: **0,7277**; AUC test
  random: **0,6729**, gap train-test **0,0547**.
- Gap AUC train-test per fold temporal lama: **0,1835**, **0,1935**, **0,2307**,
  dan **-0,1196**. Tiga gap pertama menunjukkan overfit/shift; fold terakhir
  justru memiliki test AUC lebih tinggi karena cohort-nya sangat berbeda dan hanya
  memiliki 9 positif.
- Pooled AUC lama: **0,6283**.
- Rata-rata AUC fold tanpa bobot: **0,5391**.
- Pair-weighted AUC yang hanya membandingkan pasangan within-fold: **0,5102**.
- AUC pasangan lintas fold: **0,6663**; pasangan lintas fold adalah **75,64%**
  dari seluruh pasangan positif-negatif.

Jadi pooled 0,6283 sebagian besar terbantu oleh ranking lintas cohort. Kelemahan
within-cohort terlihat dari 0,5102 dan fold Q2/Q3 lama di bawah 0,5. Nilai
umur/TVL/change adalah nilai **as-of snapshot**, bukan nilai historis pada tanggal
fold. Split listing-date ini adalah split cohort, bukan backtest historis; tidak
boleh ditafsirkan sebagai simulasi prediksi masa lalu.

### 1.4 Plafon label dan missingness tanggal

Audit label menemukan:

| Kondisi snapshot | Baris |
|---|---:|
| `mcap_usd` null tetapi `gecko_id` atau `symbol` terisi | 272 |
| `mcap_usd` terisi tetapi kedua identifier token null | 0 |
| `mcap_usd` terisi non-positive | 16 |

Odds memakai label `mcap_usd !== null`, sehingga 272 baris yang mengandung sebagian
token evidence tetap menjadi kelas negatif. Enam belas baris non-positive tetap
menjadi kelas positif untuk odds, walaupun tidak masuk comparator positif untuk
valuasi. Ini adalah noise/ketidakselarasan observasi, bukan peristiwa token launch
yang bersih.

Sebanyak 645 baris bertanggal dibandingkan dengan 113 baris tanpa tanggal:

| Kelompok | n | Base rate | TVL median | ln TVL median | change median | chain count median |
|---|---:|---:|---:|---:|---:|---:|
| Bertanggal | 645 | 16,43% | $30,54M | 17,235 | -8,075 | 1 |
| Tanpa tanggal | 113 | 33,63% | $46,30M | 17,651 | -9,057 | 2 |

Kelompok tanpa tanggal juga lebih banyak Canonical Bridge (23/113 = 20,4%), Dexs
(18 = 15,9%), dan Yield Aggregator (9 = 8,0%), sedangkan kelompok bertanggal
didominasi Dexs (81/645 = 12,6%), Liquid Staking (71 = 11,0%), dan Lending
(65 = 10,1%). Jadi 113 baris tersebut bukan holdout tambahan yang exchangeable
dengan data bertanggal. Mereka valid sebagai analisis missingness-stratified,
bukan sebagai urutan temporal tanpa imputasi tanggal.

### 1.5 Sensitivitas k

Kurva median factor error pada split lama, dengan 200 bootstrap resample
deterministik per titik:

| k | Random | Pooled temporal |
|---:|---:|---:|
| 0 | 2,988 | 2,581 |
| 0,1 | 2,871 | 2,689 |
| 0,25 | 2,699 | 2,735 |
| 0,4 | 2,578 | 2,535 |
| 0,5 | **2,528** | 2,285 |
| 0,65 | 2,614 | **2,238** |
| 0,8 | 3,067 | 2,352 |
| 1 | 3,166 | 2,771 |

Seleksi random lama memilih 0,5; pooled temporal memilih 0,65, hanya satu langkah
grid. Perbandingan langsung 0,65 minus 0,1 memberi delta median random **+0,005**
dengan bootstrap CI **[-1,059; +0,785]**, dan pooled **-0,156** dengan CI
**[-0,380; +0,179]**. Selisih lokal antar banyak k bertetangga juga memiliki CI
yang melintasi nol. Kurva tidak datar sepenuhnya, tetapi perbedaan 0,1 versus
0,65 pada random sangat didominasi noise karena hanya 28 comparator test.

Atas dasar ini frozen spec memakai **satu k global 0,5**, bukan selector berbeda
per desain. Ini membatasi fleksibilitas dan membuat sensitivitasnya eksplisit.

## 2. Eksplorasi split lama

Eksplorasi dilakukan hanya pada split yang sudah terlihat, bukan sebagai klaim test
baru. Tidak ada pengulangan grid 405 yang sama.

| Ide | Random AUC | Fold temporal lama |
|---|---:|---|
| Resep ronde 1 full-fit dikunci (`L2=0,1`) | 0,7073 | 0,462 / 0,584 / 0,602 / 0,828 |
| Umur dipusatkan menurut kategori, `L2=0,3` | 0,6932 | 0,513 / 0,573 / 0,697 / 0,839 |
| Umur dipusatkan menurut kategori, `L2=0,1` | 0,6862 | 0,502 / 0,588 / 0,697 / 0,829 |
| Umur dipusatkan menurut listing-year | 0,6902 | 0,535 / 0,481 / 0,534 / 0,835 |
| Empirical-Bayes category + chain rate | 0,6772 | 0,489 / 0,500 / 0,477 / 0,844 |
| Empirical-Bayes + umur kategori-centered | 0,6531 | 0,502 / 0,526 / 0,614 / 0,822 |
| Ensemble resep ronde 1 + EB | 0,6985 | 0,475 / 0,561 / 0,605 / 0,856 |

Pemusatan umur kategori memperbaiki fold Q2/Q3 lama, tetapi random turun dari
0,7073 resep full-fit dan belum menjadi bukti yang cukup. EB tidak membantu. Hasil
ini mendukung frozen spec yang sederhana, tetapi tidak membenarkan adopsi tanpa
fresh evaluation.

## 3. Frozen spec dan evaluasi fresh satu kali

Frozen spec ditulis **sebelum** evaluasi fresh dan tidak diubah sesudahnya:
`../.out-test/FROZEN-SPEC-R2.md`, SHA-256
`03ec408dbc4ca7f025d4e798e77722146588a10b643f71a32c39b0633cd45c79`.

Candidate odds frozen memakai:

- `age_missing` dan log umur yang dipusatkan terhadap median log umur kategori;
- chain count dan sembilan flag chain ronde 1;
- TVL relatif kategori;
- growth relatif median kategori, winsorized `[-100,100]`;
- one-hot kategori dengan count train minimal 15 plus rare/unseen;
- logistic Newton/IRLS deterministik dengan `L2=0,3`.

Valuasi frozen memakai kurva log-log kategori ronde 1 dan **k global 0,5**.
Semua statistik fit dipelajari dari train fit masing-masing. Reference like-for-like
adalah resep ronde 1 full-fit yang disimpan (`piecewise`, TVL relatif, kategori,
growth, chain, chain identity, age×TVL, `L2=0,1`).

Partisi fresh random adalah `hash32(slug, 0x5eed) % 5 === 0`: 161 test, 32
positif, 597 train. Partisi fresh temporal memakai 645 baris bertanggal dan
batas **2024-05-15** serta **2025-08-07**. Ini adalah tiga cohort-blocked tertile:
setiap tertile sekali menjadi test dan dua tertile lainnya menjadi train, 215 baris
per fold. Desain ini bukan backtest historis; caveat tersebut dipertahankan agar
fold pertama tetap memiliki train.

### 3.1 Odds fresh

| Evaluasi | Candidate AUC | Brier | P@40 | Positif / test |
|---|---:|---:|---:|---:|
| Random fresh | **0,6180** | 0,1587 | 0,275 | 32 / 161 |
| Random fresh, reference ronde 1 | 0,6422 | 0,1567 | 0,325 | 32 / 161 |
| Tertile 1 candidate | 0,5972 | 0,2154 | 0,350 | 58 / 215 |
| Tertile 2 candidate | 0,6056 | 0,1112 | 0,175 | 26 / 215 |
| Tertile 3 candidate | 0,7560 | 0,0877 | 0,200 | 22 / 215 |
| Tertile pooled candidate | **0,5804** | 0,1381 | 0,175 | 106 / 645 |
| Tertile pooled, reference ronde 1 | 0,6830 | 0,1292 | 0,450 | 106 / 645 |

Ketiga fold fresh tertile berada di atas 0,5, tetapi random AUC 0,6180 jauh di
bawah target 0,70 dan bahkan reference ronde 1 pada split baru lebih tinggi.

### 3.2 Valuasi fresh

| Evaluasi | Candidate median factor error | Train geometric mean | Five-salt average | Beats kedua |
|---|---:|---:|---:|---|
| Random fresh, 29 comparator test | ×3,316 | ×3,317 | ×2,956 | **false** |
| Tertile 1, 51 comparator test | ×3,650 | ×3,271 | ×3,518 | false |
| Tertile 2, 25 comparator test | ×2,930 | ×2,929 | ×3,390 | false |
| Tertile 3, 19 comparator test | ×4,365 | ×4,599 | ×4,872 | true |
| Tertile pooled, 95 comparator test | **×3,455** | ×3,418 | ×3,528 | **false** |

Random candidate hanya sedikit lebih baik dari geometric mean (×3,3155 vs ×3,3172),
namun kalah dari rata-rata lima salt (×2,9560). Pooled candidate kalah dari
geometric mean dan hanya mengalahkan rata-rata salt secara tidak konsisten pada
komponen-komponennya; flag pooled tetap false.

## 4. Tabel sebelum/sesudah dan gate

“Lama” adalah model produksi ronde 1 pada split lama yang sudah dilaporkan;
“fresh” adalah candidate frozen R2 pada split baru. Reference fresh ditampilkan
untuk membedakan perubahan model dari perubahan split.

| Metrik | Ronde 1 split lama | R2 candidate fresh | R2 reference fresh |
|---|---:|---:|---:|
| Random AUC | 0,6729 | 0,6180 | 0,6422 |
| Random Brier | 0,1652 | 0,1587 | 0,1567 |
| Random P@40 | 0,350 | 0,275 | 0,325 |
| Temporal pooled AUC | 0,6283 (4 quintile) | 0,5804 (3 tertile) | 0,6830 |
| Temporal pooled Brier | 0,1121 | 0,1381 | 0,1292 |
| Temporal pooled P@40 | 0,250 | 0,175 | 0,450 |
| Valuasi random | ×2,614, beats true | ×3,316, beats false | — |
| Valuasi temporal pooled | ×2,242, beats true | ×3,455, beats false | — |

| Bar | Hasil |
|---|---|
| 1. Fresh random AUC ≥ 0,70 | **Gagal**: 0,6180 |
| 2. Setiap fresh tertile AUC ≥ 0,5 | **Lulus**: 0,5972 / 0,6056 / 0,7560 |
| 3. k stabil | **Lulus secara prosedural**: satu global k=0,5; diagnosis lama memilih 0,5 random dan 0,65 pooled, selisih satu langkah |
| 4. Valuasi beats fresh dan metrik odds lama | **Gagal**: beats fresh false; P@40 fresh 0,275 di bawah 0,350 |

Gate adopsi tidak terpenuhi. Model 225e886 dipertahankan.

## 5. Artefak dan kebersihan produksi

Tidak ada perubahan pada `lib/model.ts`, `main.ts`, `scripts/verify-build.mjs`,
dashboard, screenshot, atau `out/`. Hash sumber dan artefak produksi tetap:

| Artefak | SHA-256 |
|---|---|
| `lib/model.ts` | `48805c5ef90645f6e77adc790ddbb162b89038d7dfc714e748919c151d56d6bd` |
| `dashboard/app.js` | `6f0613291e5d1b06a1ce17d9a91151e01b9dd0ab59321fad97121b64f6b82422` |
| `scripts/verify-build.mjs` | `2c496ca92d19861910a2011ac29218919663f6e9e598db250880e37b8f1813c8` |
| `out/board.json` | `798c9c5beeced651a87b11a3977af36486b0754421188747d98e2245ca204cbb` |
| `out/data.js` | `a1aaa1340f1674236c7867a4d009da2acb4ca981411afed0e8904ca070801a51` |
| `out/dossier.json` | `372d729a5148121295266e309e1884d8db44e117600b2ee1a5c1e481755a3136` |

Board production tetap 178 baris, 0 baris bertoken, dan watchlist 40/40. Karena
tidak ada adopsi atau perubahan produksi, tidak dilakukan render ulang maupun
rebuild final ronde 2. Perintah terlarang ronde 2 (submit, challenge/attest,
bundle, check, init) tidak dijalankan dan remote tidak diubah.

## 6. Caveat dan plafon yang terlihat

- Label bukan launch event: label adalah keberadaan `mcap_usd`, dengan 272 baris
  token evidence yang tetap negatif.
- Fitur snapshot tidak historis, sehingga listing-date split tidak menjadi
  backtest.
- Odds within-cohort lama hampir chance (pair-weighted 0,5102), dan fresh
  candidate pooled hanya 0,5804. Perbaikan pada fold fresh tidak menghapus
  ketidakstabilan random.
- Comparator test kecil: 29 random fresh dan 95 pooled fresh. K dan factor error
  karenanya tetap sensitif terhadap resampling.
- Frozen k=0,5 adalah aturan stabil yang defensible dari diagnosis, bukan bukti
  bahwa 0,5 optimum universal.

Kesimpulan yang dapat dipertanggungjawabkan dari ronde ini adalah **plafon
separabilitas pada label snapshot dan shift cohort**, bukan bukti teoretis bahwa
model lain tidak mungkin lebih tinggi. Produksi tetap pada commit 225e886.

## 7. Koreksi — desain tertile

Koreksi terbatas atas catatan `06f5c1a`: evaluasi temporal expanding dijalankan
**satu kali**, dengan candidate frozen, reference ronde 1, dan k global 0,5 yang
sama. Bagian 1–6 di atas tetap menjadi catatan hasil yang dahulu dilaporkan;
bagian 7 ini menjadi rujukan untuk hasil expanding dan penilaian ulang bar 2.

### 7.1 Bukti kode, angka, dan provenance frozen spec

Pada `.out-test/r2-fresh-evaluate.mjs` baris 125–134, setiap tertile menjadi
test; train dibentuk oleh komplemen test. Kutipan persis baris 130–133:

```js
const testSet = new Set(partition.testRows.map(row => row.index));
const train = dated.filter(row => !testSet.has(row.index)).map(row => row.index);
const test = partition.testRows.map(row => row.index);
return { fold: k + 1, start: partition.start ?? dated[0].date, end: partition.end, train, test };
```

Audit membership dari fungsi asli, tanpa mengulang fit lama, mengonfirmasi:

| Fold lama | Test | Train | train_rows | test_rows | Train bertanggal sesudah cohort test |
|---|---|---|---:|---:|---:|
| 1 | T1 | T2 + T3 | 430 | 215 | 430 |
| 2 | T2 | T1 + T3 | 430 | 215 | 215 |
| 3 | T3 | T1 + T2 | 430 | 215 | 0 |

`train_rows=430` di ketiga fold juga tercatat pada hasil lama dan
`fresh_evaluation_once.temporal.folds` di evidence. Dengan demikian desain aktual
adalah cohort-blocked leave-one-tertile-out; fold 1 dan 2 mengandung future leakage
bila ditafsirkan sebagai expanding walk-forward. Metadata hasil lama
`temporal.design` (script asli baris 265; JSON lama baris 149) menyebut
`three expanding listing-date tertiles`, sehingga label tersebut keliru.
Bagian 3 laporan lama sudah mendeskripsikan train dua tertile lainnya dengan
akurat, tetapi bar 2 bagian 4 menilai tiga AUC cohort-blocked. Kelulusan itu
belum merupakan bukti kelulusan setiap fold walk-forward.

**Batas bukti frozen spec:** salinan `.out-test/FROZEN-SPEC-R2.md` yang tersedia
memiliki SHA-256 `03ec408dbc4ca7f025d4e798e77722146588a10b643f71a32c39b0633cd45c79`,
identik dengan hash yang dicatat pada laporan, evidence, dan hasil lama. Baris 31
salinan itu berbunyi: “Each contiguous tertile is the test fold once; train on the
other two tertiles”, dan secara eksplisit menyebut cohort-blocked cross-validation.
Kutipan “train on all earlier dated rows and test on that tertile” pada konteks
instruksi koreksi tidak ditemukan di salinan tersebut. Jadi penyimpangan kode
terhadap kalimat frozen spec itu **tidak terbukti dari artefak yang tersedia**.
Penyimpangan terhadap desain expanding yang diminta, salah label metadata, dan
cakupan kelulusan bar 2 terbukti; koreksi ini mengikuti instruksi expanding tanpa
mengubah frozen spec maupun artefak evaluasi lama.

### 7.2 Satu evaluasi expanding yang terkoreksi

Input `.out-test/r2-snapshot.json` merupakan salinan byte-identik snapshot lama:
SHA-256 `42a71213519479f3a180cc5010cbbf6bd18a2447fa0ad29e4c5122b6c9184393`,
758 protokol, `as_of=2026-11-14`. Batas tertile tetap 2024-05-15 dan 2025-08-07,
dengan 645 baris bertanggal dan 113 baris tanpa tanggal dikecualikan.

| Fold koreksi | Train | Test | Train / test | Maksimum tanggal train | Minimum tanggal test |
|---|---|---|---:|---|---|
| A | T1: tanggal < 2024-05-15 | T2: 2024-05-15 ≤ tanggal < 2025-08-07 | 215 / 215 | 2024-05-14 | 2024-05-15 |
| B | T1 + T2: tanggal < 2025-08-07 | T3: tanggal ≥ 2025-08-07 | 430 / 215 | 2025-07-29 | 2025-08-07 |

T1 memiliki nol baris earlier untuk train, sehingga hanya dipakai sebagai cohort
train awal. Pooled memuat **430 baris test unik, 48 positif odds, dan 44 comparator
valuasi**; setiap baris test diprediksi sekali. Pada kedua fold, overlap train/test
dan jumlah train masa depan sama-sama nol. Baris bertanggal sama tetap bersama.

Script baru mengeksekusi potongan fungsi fitur/fit/valuasi asli secara verbatim,
dengan model dan snapshot diinjeksikan. Candidate L2=0,3, reference L2=0,1,
Newton/IRLS, preprocessing train-only, kurva valuasi, k=0,5, cap, baseline geometric
mean, dan lima salt `0x45a1 / 0x1234 / 0x9999 / 0x0001 / 0xabcd` tetap sama.
Perubahan eligibility train ialah `listed_at < partition.start` pada test T2/T3.
Tidak ada tuning, pemilihan candidate, atau evaluasi ulang random.

### 7.3 Odds: hasil terkoreksi dibanding cohort-blocked lama

| Desain / test | Positif / test | Candidate AUC | Candidate Brier | Candidate P@40 | Reference R1 AUC | Reference R1 Brier | Reference R1 P@40 |
|---|---:|---:|---:|---:|---:|---:|---:|
| Cohort-blocked lama / T1 | 58 / 215 | 0,59718867 | 0,21541412 | 0,350 | 0,62815726 | 0,18908052 | 0,450 |
| Cohort-blocked lama / T2 | 26 / 215 | 0,60561661 | 0,11117612 | 0,175 | 0,63308913 | 0,10789922 | 0,200 |
| **Expanding A / T2** | **26 / 215** | **0,63553114** | **0,11487869** | **0,175** | **0,63797314** | **0,10449297** | **0,175** |
| Cohort-blocked lama / T3 | 22 / 215 | 0,75600565 | 0,08772840 | 0,200 | 0,76165803 | 0,09069394 | 0,225 |
| **Expanding B / T3** | **22 / 215** | **0,75600565** | **0,08772840** | **0,200** | **0,76165803** | **0,09069394** | **0,225** |
| Cohort-blocked lama / pooled T1–T3 | 106 / 645 | 0,58037246 | 0,13810621 | 0,175 | 0,68300837 | 0,12922456 | 0,450 |
| **Expanding / pooled T2–T3** | **48 / 430** | **0,63176265** | **0,10130355** | **0,175** | **0,65505017** | **0,09759346** | **0,175** |

Fold B memiliki membership dan urutan train/test identik dengan fold 3 lama;
kesamaan persis kedua metrik odds serta seluruh hasil valuasinya diverifikasi
dalam run koreksi. Pooled lama dan baru memiliki populasi test berbeda (645
versus 430); selisih pooled tidak boleh dibaca sebagai peningkatan model pada
populasi test yang sama.

### 7.4 Valuasi candidate k=0,5

| Desain / test | Comparator test | Median factor error | Train geometric mean | Five-salt average | Beats kedua |
|---|---:|---:|---:|---:|---|
| Cohort-blocked lama / T1 | 51 | ×3,650042 | ×3,271439 | ×3,518205 | false |
| Cohort-blocked lama / T2 | 25 | ×2,930257 | ×2,928841 | ×3,389933 | false |
| **Expanding A / T2** | **25** | **×2,420610** | **×3,446791** | **×3,363116** | **true** |
| Cohort-blocked lama / T3 | 19 | ×4,364852 | ×4,598575 | ×4,871536 | true |
| **Expanding B / T3** | **19** | **×4,364852** | **×4,598575** | **×4,871536** | **true** |
| Cohort-blocked lama / pooled T1–T3 | 95 | ×3,455222 | ×3,417613 | ×3,527746 | false |
| **Expanding / pooled T2–T3** | **44** | **×2,885935** | **×3,897649** | **×3,750710** | **true** |

Pooled memakai median seluruh factor error test, masing-masing sekali; untuk
noise, factor error dipool dahulu per salt, lalu lima median salt dirata-ratakan
secara aritmetis. Ini bukan rata-rata median fold. Train comparator A/B masing-masing
51/76; `comparator_rows=127` pada pooled adalah jumlah count per fit yang dapat
menghitung ulang comparator train yang sama, bukan 127 comparator train unik.

### 7.5 Penilaian ulang bar 2 dan verdict

**Bar 2, “setiap fold walk-forward AUC ≥ 0,5”: LULUS**, berdasarkan dua fold
expanding yang sah: A **0,63553114** dan B **0,75600565**. T1 tidak mempunyai
fold test walk-forward karena tidak ada train earlier. Reference ronde 1 juga
di atas 0,5 pada A/B (0,63797314 / 0,76165803). Dasar penilaian bar 2 ini
menggantikan dasar cohort-blocked pada bagian 4.

**Verdict keseluruhan tetap BELUM; tidak ada adopsi.** Valuasi temporal pooled
terkoreksi kini beats kedua baseline, tetapi gate random tetap gagal: candidate
AUC 0,61797481 < 0,70 dan valuasi random ×3,315529 mengalahkan geometric mean
×3,317159 tetapi kalah dari five-salt average ×2,955973 (`beats_both=false`).
Kelulusan temporal tidak memenuhi gate random tersebut. Fitur tetap nilai
as-of snapshot, sehingga expanding cohort split ini tetap bukan backtest fitur
historis.

### 7.6 Jejak reproduksi dan verifikasi

Perintah run tunggal, dari makefun: `node .out-test/r2-fresh-corrected.mjs`.
Script menolak menjalankan ulang evaluasi yang sudah dimulai. Hasil mencatat
`evaluation_runs=1`, `completed_once=true`, audit tanggal, dan hash membership.
Ringkasan script serta angka lengkap dicatat pada key baru `corrected_temporal`
di evidence; blok `fresh_evaluation_once` lama dipertahankan.

| Artefak koreksi / input sejarah | SHA-256 |
|---|---|
| `.out-test/r2-fresh-corrected.mjs` | `48f8d06273b55f084a50aa6c52b52d8ea1f5788006db7079dd9f2fa0d013184f` |
| `.out-test/r2-fresh-corrected-results.json` | `484a9284781ca366f77ca610395b5a2f0df7f1386cf98f1dc935eb71491a9866` |
| `.out-test/r2-fresh-evaluate.mjs` | `9f9b3049fc463d646a21d0d78c133c20c097b2ec90b777d3c7d68e912231f363` |
| `.out-test/r2-fresh-results.json` | `6a397f4ab2f75cef3888e10f13b465745f5566cf0d59303044be04e54f90fd33` |

Script, hasil, dan salinan snapshot berada di `.out-test/`, di luar repo; commit
koreksi hanya mencakup laporan dan evidence. Hash model, frozen spec, script asli,
dan hasil lama diverifikasi sama sebelum dan sesudah evaluasi.
