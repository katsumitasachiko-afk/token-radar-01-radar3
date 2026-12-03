# MODEL-FIX-REPORT — radar-3

Audit 3 Desember 2026 UTC / 4 Desember WIB, dari commit dasar `d12b1ff`.
Anchor tetap `091dc855ac09e8fed8be59c8ddfeba8f356d7b90`, round `34506501`.
Angka final dibaca dari build sendiri atas snapshot kit-97. Bukti terstruktur,
resep pencarian, skor seleksi k, metrik tiap fold, dan hash artefak disimpan di
[MODEL-FIX-EVIDENCE.json](MODEL-FIX-EVIDENCE.json).

**Verdict saya: belum layak submit sebagai model prediksi yang sudah kuat.**
Perbaikan valuasi berhasil mengalahkan kedua baseline stabil pada kedua split,
dan artefak sudah konsisten serta dapat direproduksi. Namun odds belum mencapai
aspirasi AUC acak 0,70, beberapa metrik odds memburuk terhadap ronde sebelumnya,
dan kemampuan membedakan protokol di dalam beberapa cohort waktu masih lemah.
Ambang 0,70 adalah sasaran internal, bukan syarat resmi kompetisi.

## Diagnosis dan perubahan

Seleksi prediction shrinkage sebelumnya mengoptimalkan log-MSE, sedangkan hasil
valuasi dilaporkan sebagai median factor error. Rekonstruksi selector log-MSE
menghasilkan k=1, error acak ×3,166 dan pooled ×2,868. Mengganti objektif dengan
median factor error pada empat fold hash saja ternyata **belum cukup**: k full
dan acak masih 1, acak tetap ×3,166, pooled ×2,771. Jadi ekspektasi bahwa
penggantian loss otomatis memilih k sekitar 0,5 tidak terbukti pada partisi itu.

Implementasi final memilih k dari `[0, 0.1, 0.25, 0.4, 0.5, 0.65, 0.8, 1]`,
berdasarkan minimum **median factor error dari seluruh prediksi inner out-of-fold**.
Setiap inner fit mempelajari garis global/kategori, mean log mcap, dan cap hanya
dari inner train. Full fit dan outer random memakai leave-one-out agar 128/100
komparator yang terbatas tidak dipotong lagi menjadi fold kecil. Setiap outer
temporal fit memakai expanding listing-date CV di dalam train-nya sendiri agar
arah waktu validasi tetap terjaga. Rancangan inner CV ini merupakan perubahan
metodologi yang nyata dan menambah caveat sensitivitas, bukan sekadar ganti loss.

Persamaan final:

```text
category_log = category_intercept + category_slope × log10(TVL)
prediction_log = mean_train_log_mcap + k × (category_log − mean_train_log_mcap)
fitted_value = clamp(10^prediction_log, 1, max_train_mcap)
implied_value = round(fitted_value × odds)
```

Bobot slope kategori tetap `n/(n+18) × Sxx/(Sxx+1)`, dan pusat kategori meminjam
kekuatan dari garis global. k bukan pengali nilai USD, melainkan penyusut deviasi
log-prediction terhadap rata-rata log mcap latih.

| Fit | Komparator train | Prediksi inner uji | Metode inner | k terpilih | Inner median factor error |
|---|---:|---:|---|---:|---:|
| Board penuh | 128 | 128 | Leave-one-out | 0,10 | ×3,607635 |
| Outer random | 100 | 100 | Leave-one-out | 0,65 | ×3,964562 |
| Outer temporal 1 | 34 | 29 | Expanding listing-date | 0,50 | ×4,414177 |
| Outer temporal 2 | 58 | 47 | Expanding listing-date | 0,50 | ×2,660137 |
| Outer temporal 3 | 75 | 60 | Expanding listing-date | 0,65 | ×2,633550 |
| Outer temporal 4 | 87 | 70 | Expanding listing-date | 0,25 | ×2,916352 |

Kontrol valuasi sekarang memiliki dua patokan stabil: geometric-mean mcap train
dan rata-rata aritmetika median factor error dari lima salt hash tetap
`0x45a1, 0x1234, 0x9999, 0x0001, 0xabcd`. Untuk setiap salt, semua error temporal
di-pool dulu, baru dihitung mediannya; lima median itu kemudian dirata-ratakan.
Ini berbeda dari merata-ratakan prediksi USD. Legacy `0x45a1` hanya pembanding.
Flag beats dihitung dari error yang belum dibulatkan dan harus memenuhi keempat
ketidaksamaan: model < mean dan model < rata-rata hash, pada acak maupun pooled.

Ada dua sisa edit pada state awal yang juga diselesaikan: nama field
`inner_log_mse` pada initializer dan referensi `ensembleWalkFactors` yang sudah
tidak ada pada perhitungan beats. Keduanya tidak dibawa ke hasil final.

## Sebelum dan sesudah

Kolom “awal” adalah kode `d12b1ff` yang dijalankan ulang pada snapshot terverifikasi.
Kolom “sebelum ronde ini” memakai desain pooled dan pencarian odds 105 kombinasi
yang direkonstruksi saat diagnosis. Kolom final memakai kode akhir setelah label
chain Binance diperbaiki. AUC/P@40 lebih tinggi lebih baik; Brier/factor error
lebih rendah lebih baik.

| Metrik odds | Awal `d12b1ff` | Sebelum ronde ini | Final |
|---|---:|---:|---:|
| AUC acak | 0,6432 | 0,6742 | **0,6729** |
| Brier acak | 0,1640 | 0,1619 | **0,1652** |
| P@40 acak | 0,325 | 0,400 | **0,350** |
| Positif / baris uji acak | 37 / 165 | 37 / 165 | **37 / 165** |
| AUC walk-forward pooled | Belum dihitung | 0,6319 | **0,6283** |
| Brier walk-forward pooled | Belum dihitung | 0,1128 | **0,1121** |
| P@40 walk-forward pooled | Belum dihitung | 0,275 | **0,250** |
| Positif / baris uji pooled | Belum dihitung | 67 / 516 | **67 / 516** |
| AUC cutoff terakhir saja | 0,8380 | 0,8259 | 0,8259 |
| Brier cutoff terakhir saja | 0,0600 | 0,0618 | 0,0618 |
| P@40 cutoff terakhir saja | 0,175 | 0,175 | 0,175 |
| Positif / uji cutoff terakhir | 9 / 129 | 9 / 129 | 9 / 129 |

Angka lama 0,838 benar untuk cohort kecil tersebut, tetapi merupakan artefak
pemilihan cohort bila dipakai sebagai klaim performa walk-forward umum. Ia bukan
nilai pooled dan tidak boleh dibandingkan seolah-olah populasi ujinya sama.

| Metrik valuasi | Awal `d12b1ff` | Sebelum ronde ini | Final |
|---|---:|---:|---:|
| Median factor error acak | ×3,166 | ×3,166 | **×2,614** |
| Komparator uji acak | 28 | 28 | **28** |
| Komparator train acak | 100 | 100 | **100** |
| Median factor error pooled | Belum dihitung | ×2,868 | **×2,242** |
| Komparator uji pooled | Belum dihitung | 61 | **61** |
| Komparator train per fold | Belum dihitung | 34 / 58 / 75 / 87 | **34 / 58 / 75 / 87** |
| Error cutoff terakhir saja | ×6,392 | ×6,392 | **×5,352** |
| Komparator uji cutoff terakhir | 8 | 8 | **8** |
| Komparator full fit | 128 | 128 | **128** |
| Prediction k full fit | 1, implisit | 1 | **0,10** |
| Beats kedua baseline stabil pada kedua split | Belum diuji | false | **true** |

`comparator_rows=254` pada payload pooled adalah jumlah komparator train dari
keempat fit (34+58+75+87), dengan penggunaan ulang baris train; **bukan 254
komparator unik**. Jumlah komparator uji pooled yang berbeda adalah 61.

| Baseline median factor error | Acak, sebelum → final | Temporal, sebelum → final | Pemakaian |
|---|---:|---:|---|
| Geometric-mean train | ×2,988 → **×2,988** | pooled ×2,581 → **×2,581** | Patokan beats |
| Rata-rata lima median salt | ×3,004 → **×3,004** | pooled ×2,999 → **×2,999** | Patokan beats |
| Legacy satu salt `0x45a1` | ×2,182 → ×2,182 | pooled ×2,723 → ×2,723 | Perbandingan saja |
| Legacy satu salt, cutoff terakhir | ×2,182 → ×2,182 | ×4,719 → ×4,719 | Catatan desain lama, 8 komparator temporal |

Baseline stabil dihitung ulang saat audit; kode awal hanya mengeluarkan legacy.
Pada desain pooled, median tiap salt adalah:

| Salt | Acak | Pooled |
|---|---:|---:|
| `0x45a1` | ×2,182 | ×2,723 |
| `0x1234` | ×3,771 | ×2,706 |
| `0x9999` | ×2,455 | ×2,956 |
| `0x0001` | ×3,533 | ×4,017 |
| `0xabcd` | ×3,078 | ×2,591 |
| Rata-rata dari angka yang belum dibulatkan | **×3,004** | **×2,999** |

Model final masih kalah terhadap legacy acak ×2,182; ini tetap dilaporkan.
Ia mengalahkan **rata-rata salt yang ditentukan sebelumnya** dan mean train pada
kedua split, sesuai definisi beats. Flag ini tidak berarti menang atas setiap salt.
Kontrol odds hash-only juga diperiksa: AUC acak 0,4635 / pooled 0,5998,
sehingga keduanya di bawah batas kontrol 0,65.

## Ronde odds dan batas hasilnya

Outer split acak tetap `hash32(slug, 97) % 5 === 0`; 165 baris uji tidak berubah.
Empat fold hash inner (`salt=0x6c8e`) memilih resep dan L2 menggunakan AUC pooled
inner, dengan Brier sebagai pemecah tie. Median kategori, imputasi umur, bucket
kategori, centering interaksi, serta standardisasi dipelajari dari inner train.
Nilai mcap/gecko/symbol tidak masuk prediktor.

Yang dicoba pada satu ronde perluasan ini:

- Representasi umur log, band, dan piecewise dengan hinge 180/365/730 hari,
  masing-masing disertai flag tanggal hilang.
- TVL tidak dipakai / absolut / relatif kategori; resep baru juga mencoba
  **TVL absolut dan relatif bersamaan**.
- Pertumbuhan relatif kategori, chain count, kategori umum dengan rare bucket,
  serta variasi tanpa fitur-fitur tersebut dari resep lama.
- Flag Ethereum, Solana, Arbitrum, Base, Optimism, **Binance**, Polygon,
  Avalanche, dan Bitcoin. Ejaan mengikuti snapshot; semua flag punya variasi
  nyata (105–424 baris positif), bukan kolom nol.
- Interaksi centered ln(age+1) × centered ln(TVL), dengan dan tanpa kategori.
- Grid L2 diperluas menjadi `[0.001, 0.003, 0.01, 0.04, 0.1, 0.3, 1, 3, 10]`.

Total 45 resep × 9 L2 = **405 kombinasi** per training set. Best inner AUC
full-data adalah **0,705868** (L2 0,1); best inner pada train random adalah
**0,702954** (L2 0,3). Keduanya memilih umur piecewise, TVL relatif, growth,
chain count, identitas chain, dan interaksi umur×TVL; full fit memakai kategori,
random fit tidak. Resep terpilih itu memperoleh outer random AUC **0,6729**.

Solver logistik kini memakai Newton/IRLS dengan Hessian beridge dan faktorisasi
Cholesky, menggantikan 1.200 epoch gradient descent. Objektif tetap mean
log-loss + L2 dengan intercept tanpa penalti; solver ini membuat pencarian
berulang pada inner fold praktis dijalankan secara deterministik.

Jadi target 0,70 **belum tercapai**. AUC acak juga turun dari 0,6742 pada ronde
sebelumnya, Brier naik dari 0,1619 ke 0,1652, dan P@40 turun dari 0,40 ke 0,35.
Pilihan inner dipertahankan secara jujur; model tidak dipilih ulang berdasarkan
skor outer yang lebih menguntungkan. Ini adalah batas hasil prosedur/ruang resep
yang dicoba, **bukan bukti plafon teoretis bahwa tidak ada model yang bisa ≥0,70**.
Semua resep diseleksi di inner CV, bukan dievaluasi lalu dipilih pada outer test.

Pooled walk-forward memakai empat jendela train yang berkembang. Batas tanggal
memisahkan tanggal yang sama; setiap baris uji menyumbang satu prediksi saja.
Metrik dihitung ulang dari gabungan prediksi, bukan rata-rata metrik fold.

| Fold: awal uji → akhir eksklusif | Baris train | Uji odds / positif | AUC odds | Komparator train / uji | Error valuasi | k |
|---|---:|---:|---:|---:|---:|---:|
| 2023-07-04 → 2024-08-26 | 129 | 128 / 27 | 0,5171 | 34 / 24 | ×2,182 | 0,50 |
| 2024-08-26 → 2025-05-20 | 257 | 127 / 17 | 0,4262 | 58 / 17 | ×2,242 | 0,50 |
| 2025-05-20 → 2026-02-02 | 384 | 132 / 14 | 0,3874 | 75 / 12 | ×3,373 | 0,65 |
| 2026-02-02 → akhir | 516 | 129 / 9 | 0,8259 | 87 / 8 | ×5,352 | 0,25 |
| **Pooled** | — | **516 / 67** | **0,6283** | **61 uji unik** | **×2,242** | Per fold |

Sebanyak 113 baris tanpa tanggal dikecualikan dari temporal. Pooled AUC dapat
memuat sinyal perbedaan base rate antarkohort; AUC fold 2/3 di bawah 0,5 adalah
kelemahan nyata yang tidak ditutupi oleh angka pooled.

## Selisih intercept terselesaikan

| Input | Ukuran | SHA-256 |
|---|---:|---|
| `token-radar-01-kit/input/snapshot.json` (95) | 247.940 byte | `42a71213519479f3a180cc5010cbbf6bd18a2447fa0ad29e4c5122b6c9184393` |
| `token-radar-01-kit-97/input/snapshot.json` (97) | 247.940 byte | `42a71213519479f3a180cc5010cbbf6bd18a2447fa0ad29e4c5122b6c9184393` |

Keduanya identik, 758 protokol, 128 komparator. OLS global dihitung ulang pada
keduanya: slope **0,5222655485140031**, intercept **3,024672805198797**.
Kode `d12b1ff` juga mereproduksi pasangan tersebut.

Pasangan **0,52219 / 2,95733** pada BUILD-REPORT ternyata sama persis dengan
koefisien kategori **Onchain Capital Allocator**, n=2. Penyebabnya adalah salah
atribusi koefisien kategori sebagai global dalam laporan, bukan perubahan
snapshot. BUILD-REPORT sudah diberi koreksi dan rujukan ke laporan ini.

## Dashboard, render, dan determinisme

Dashboard menjelaskan fitur odds yang benar-benar terpilih, empat fold pooled,
objektif seleksi k, dua baseline stabil, legacy terpisah, dan caveat AUC <0,70.
Model lab merefit kurva dari seluruh comparator samples dan menerapkan
`model_summary.valuation.prediction_k` serta mean log penuh yang sama dengan
backend. Pengaturan default shrink=1 / oddsShift=0 **cocok tepat untuk seluruh
178 fitted_value_usd**; verifikasi menghitung fitted value secara independen
dari jalur display default. Skenario slider non-default, fallback kategori,
filter Lending 14 baris, dan filter tanpa hasil juga lolos.

Sumber dashboard: app.css 14.979 + app.js 31.229 + index.html 492 = **46.700 byte**.
Teks dossier **46.966 / 65.536 byte**, tanpa pemotongan. `data.js` berada di luar
folder dashboard sebagaimana struktur build sebelumnya.

Tiga PNG final dirender ulang dengan Chromium di InstaBox **bagusagent**, dengan
staging remote di `/data/home/workspace/makefun/.out-test/`. URL board utama,
`#detail=lightning-network`, dan `#cat=Lending` diverifikasi lewat DOM. Setiap PNG
divalidasi signature, CRC semua chunk, dekompresi IDAT, dimensi **1440×900**,
ukuran <512 KiB, hash transfer, dan perbedaannya dari seluruh starter serta
screenshot lama. Mesin sesudah render diverifikasi **suspended**, ready=false,
revision 40.

| Screenshot | Byte | SHA-256 |
|---|---:|---|
| `screenshots/1-board.png` | 140.411 | `d7f742170f841a746f41bc7405c36f03cd4f81b3ceabd331dc65865bbd00c372` |
| `screenshots/2-detail.png` | 210.704 | `c18ed983ae28b0b791e33d92d0035fe9624fbd1d0d6bb98a42465054644f9273` |
| `screenshots/3-filtered.png` | 138.268 | `8194d005b737a1f8c621876a0e86465409357aa7bc35199740713a9b12f2da35` |

Setelah screenshot final terpasang, dua build penuh ke `.out-test/` menghasilkan
**sembilan file yang byte-identik**. Build final ke repo `out/` identik dengan
staging untuk kesembilan file. Dossier juga sama dengan byte hasil
`buildDossier`; vendor sama dengan starter. Board tetap **178 baris**, **0 token**,
40/40 watchlist, self-check 12/12. Probe membalik semua 165 label outer random
test tanpa mengubah training rows; objek seleksi odds dan k tetap identik.

| Artefak final | Byte | SHA-256 (sama untuk kedua staging dan out/) |
|---|---:|---|
| `board.json` | 419.009 | `798c9c5beeced651a87b11a3977af36486b0754421188747d98e2245ca204cbb` |
| `data.js` | 453.373 | `a1aaa1340f1674236c7867a4d009da2acb4ca981411afed0e8904ca070801a51` |
| `dossier.json` | 700.934 | `372d729a5148121295266e309e1884d8db44e117600b2ee1a5c1e481755a3136` |

Perintah reproduksi, dari repo (Node 24.22.1 pada audit ini):

```bash
node main.ts --input ../token-radar-01-kit-97/input/snapshot.json --output ../.out-test
node scripts/verify-build.mjs --output ../.out-test --record ../.out-test/repro1.json
node main.ts --input ../token-radar-01-kit-97/input/snapshot.json --output ../.out-test
node scripts/verify-build.mjs --output ../.out-test --compare ../.out-test/repro1.json
node main.ts --input ../token-radar-01-kit-97/input/snapshot.json --output out
node scripts/verify-build.mjs --output out --compare ../.out-test/repro1.json
```

Top 3 board final: Steer Protocol **$5.037.284**, Anemoy Capital **$4.254.864**,
Manta CeDeFi **$3.646.202**. k full 0,1 membuat nilai fitted lebih dekat ke mean;
urutan sekarang lebih dipengaruhi odds. Perubahan besar urutan ini adalah
konsekuensi metode, bukan bukti kandidat tersebut akan meluncurkan token.

## Caveat tersisa dan pekerjaan sebelum rekomendasi submit

- **Odds belum cukup kuat:** AUC acak 0,6729 <0,70; dibanding ronde sebelumnya,
  AUC, Brier acak, dan P@40 memburuk. Fold waktu kedua/ketiga bahkan di bawah
  chance. Diperlukan bukti diskriminasi dan kalibrasi pada evaluasi independen.
- **Seleksi k sensitif:** full k=0,1 dan random k=0,65 berbeda jauh; empat-fold
  hash median-loss saja masih memilih 1. Pilihan LOO dan temporal inner dilakukan
  selama diagnosis dengan hasil outer yang sudah diketahui. Walaupun kode tidak
  menggunakan label outer untuk seleksi (probe lulus), outer ini sudah sering
  dilihat sehingga tidak lagi setara test yang belum pernah disentuh. Bekukan
  prosedur ini dan uji pada data/evaluasi independen sebelum mengklaim generalisasi.
- **Jumlah komparator kecil:** 28 acak, 61 pooled; fold terakhir masih hanya 8
  dengan error ×5,352. Beats adalah hasil deskriptif, belum bukti signifikansi
  atau kestabilan pada snapshot lain. Model tidak menang atas setiap salt.
- **Label adalah mcap tercatat**, bukan peristiwa peluncuran token di masa depan.
  TVL, growth, dan chain adalah fitur satu snapshot; listing-date split bukan
  backtest historis. Survivorship, missing parent lineage, dan informasi token
  yang tidak lengkap tetap membatasi interpretasi.

Artefak sudah siap direview dan perbaikan valuasi memenuhi definisi beats yang
diminta. Alasan menahan rekomendasi submit adalah mutu bukti model di atas,
bukan klaim gagal gate resmi. Catatan check lama di CHECK-REPORT-2 hanya berlaku
pada build lama; audit ini tidak menjalankan bundle, check, init, atau submit,
dan tidak mengubah remote GitHub. Paket final perlu prosedur rilisnya sendiri
ketika koordinator memutuskan waktunya.
