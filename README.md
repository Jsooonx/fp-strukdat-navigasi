# Aplikasi Navigasi Multi Tujuan

Final Project Struktur Data  
Nama: M. Gielang Fitrawan Mukhlish  
NRP: 5024251019

Aplikasi web navigasi dengan beberapa titik tujuan (mirip fitur multi tujuan di Grab atau Gojek). Pengguna memilih 1 titik awal dan beberapa titik tujuan langsung di peta OpenStreetMap, lalu aplikasi menampilkan serta membandingkan rute menggunakan dua cara: Sesuai Urutan dan Otomatis (Greedy Algorithm).

## Simulasi Demo

![Simulasi Aplikasi Navigasi Multi Tujuan](./screenshoot/demo.gif)

## Fitur

- Pilih 1 titik awal (A) dan beberapa titik tujuan (1, 2, 3, dst) langsung dengan klik di peta.
- Mode Sesuai Urutan: mengunjungi titik tujuan sesuai urutan klik pengguna.
- Mode Otomatis (Greedy): selalu menuju titik tujuan terdekat yang belum dikunjungi sampai selesai.
- Menampilkan garis rute di peta, titik animasi bergerak, urutan kunjungan, jarak tiap ruas, jarak total, dan tabel perbandingan kedua mode.
- Menampilkan visualisasi Graph dan Matriks Jarak (Adjacency Matrix).

## Struktur File

- `index.html` : tampilan halaman web (sidebar, peta, modal graph)
- `style.css` : styling interface
- `algo.js` : struktur data matriks jarak, rumus Haversine, mode Sesuai Urutan, dan algoritma Greedy
- `app.js` : peta Leaflet, ambil rute dari OSRM API, animasi titik bergerak, dan update tampilan

## Algoritma Singkat (`algo.js`)

- Graph disimpan sebagai matriks jarak 2D (`matriks[dari][ke]`) berisi jarak antar titik dalam km dari OSRM (jika gagal, otomatis memakai Haversine).
- `ruteSesuaiUrutan`: menelusuri titik dari indeks 0 sampai terakhir secara berurutan, kompleksitas waktu O(N).
- `ruteGreedy`: memakai array `sudahDikunjungi` untuk melacak titik yang belum dilewati, lalu di setiap langkah memilih jarak terkecil dari posisi saat ini, kompleksitas waktu O(N^2).

## Cara Menjalankan

Jalankan lewat server lokal (atau VS Code Live Server) agar peta OpenStreetMap bisa dimuat dengan normal:

```bash
python -m http.server 8000
```

Lalu buka `http://localhost:8000` di browser.
