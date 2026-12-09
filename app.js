// array warna HEX untuk membedakan tiap rute di peta.
const WARNA = ['#059669', '#2563eb', '#7c3aed', '#d97706', '#e11d48', '#0891b2'];

// variabel untuk menyimpan data aplikasi.
let titik = [];
let matriks = [];
let sumber = 'osrm';
let hasil = { sequential: null, greedy: null };
let garis = { sequential: null, greedy: null };
let modeAktif = '';
let loading = false;
let animTimer = null;
let titikJalan = null;

// helper untuk mengambil elemen HTML.
const $ = (id) => document.getElementById(id);

// untuk menampilkan map OpenStreetMap. (harus dijalankan lewat server live supaya tidak keblokir)
const map = L.map('map', { center: [-7.2819, 112.7953], zoom: 14, zoomControl: false });
L.control.zoom({ position: 'bottomright' }).addTo(map);
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom: 19,
  attribution: '&copy; OpenStreetMap contributors',
}).addTo(map);

const layerRute = L.layerGroup().addTo(map);
const layerMarker = L.layerGroup().addTo(map);

// untuk nambah titik ketika user klik map.
map.on('click', (e) => {
  if (loading) return;
  titik.push({ lat: e.latlng.lat, lng: e.latlng.lng });
  updateSemuaTitik();
});

// untuk hapus 1 titik atau reset semua.
function hapusTitik(i) {
  if (loading) return;
  titik.splice(i, 1);
  updateSemuaTitik();
}

function resetSemua() {
  if (loading) return;
  titik = [];
  updateSemuaTitik();
}

// merapihkan label titik, hapus rute lama, dan refresh marker dan sidebar.
function updateSemuaTitik() {
  titik.forEach((t, i) => {
    t.isOrigin = i === 0;
    t.label = i === 0 ? 'Titik Awal (A)' : 'Tujuan ' + i;
    t.kode = i === 0 ? 'A' : 'T' + i;
  });

  // untuk mereset hasil lama ketika ada perubahan pada titik.
  hasil = { sequential: null, greedy: null };
  garis = { sequential: null, greedy: null };
  modeAktif = '';
  hentiAnimasi();
  layerRute.clearLayers();
  $('results-section').classList.add('hidden');
  $('warning-banner').classList.add('hidden');

  gambarMarker();
  tampilinSidebarTitik();
}

// untuk menampilkan marker titik awal dan tujuan di map.
function gambarMarker(urutan) {
  layerMarker.clearLayers();

  titik.forEach((t, i) => {
    const rank = urutan ? urutan.indexOf(i) : -1;
    const badge = !t.isOrigin && rank > 0 ? `<span class="pin-visit-badge">#${rank}</span>` : '';
    const icon = L.divIcon({
      className: 'custom-map-pin-wrapper',
      html: `<div class="map-pin ${t.isOrigin ? 'map-pin--origin' : 'map-pin--dest'}">${t.isOrigin ? 'A' : i}${badge}</div>`,
      iconSize: [34, 34],
      iconAnchor: [17, 17],
    });

    const teksRank = !t.isOrigin && rank > 0 ? `<br><b>Dikunjungi ke-${rank}</b>` : '';
    L.marker([t.lat, t.lng], { icon, zIndexOffset: t.isOrigin ? 1000 : 500 + i })
      .bindTooltip(`<b>${t.label}</b><br>${t.lat.toFixed(5)}, ${t.lng.toFixed(5)}${teksRank}`, { direction: 'top', offset: [0, -18] })
      .addTo(layerMarker);
  });
}

// untuk update daftar titik & status tombol di sidebar
function tampilinSidebarTitik() {
  const n = titik.length;
  $('points-count').textContent = n + ' titik';

  const panduan = [
    ['Klik di peta untuk menentukan <strong>Titik Awal (A)</strong>.', 'Klik peta untuk menempatkan Titik Awal (A)'],
    ['Klik di peta untuk menambahkan <strong>Titik Tujuan</strong> (minimal 2 tujuan).', 'Klik peta untuk menambahkan Tujuan 1'],
    ['Tambahkan minimal <strong>1 titik tujuan lagi</strong> agar bisa dibandingkan.', 'Klik peta untuk menambahkan Tujuan 2'],
  ];
  const teks = panduan[n] || [
    'Siap dijalankan! Pilih <strong>Sesuai Urutan</strong> atau <strong>Otomatis (Greedy)</strong>.',
    `${n} titik dipilih · Klik peta untuk tambah Tujuan ${n}`,
  ];
  $('status-guide').innerHTML = teks[0];
  $('map-floating-text').textContent = teks[1];

  $('btn-sequential').disabled = n < 3;
  $('btn-greedy').disabled = n < 3;
  $('btn-reset').disabled = n === 0;
  $('btn-graph-modal').disabled = !hasil.sequential;

  if (n === 0) {
    $('points-list').innerHTML = '<li class="empty-state">Belum ada titik dipilih. Klik langsung pada peta untuk memilih titik awal lalu beberapa titik tujuan.</li>';
    return;
  }

  $('points-list').innerHTML = titik
    .map((t, i) => `
      <li class="point-item" onclick="map.panTo([${t.lat}, ${t.lng}])">
        <span class="point-badge ${t.isOrigin ? 'point-badge--origin' : 'point-badge--dest'}">${t.isOrigin ? 'A' : i}</span>
        <div class="point-info">
          <span class="point-name">${t.label}</span>
          <span class="point-coords">${t.lat.toFixed(5)}, ${t.lng.toFixed(5)}</span>
        </div>
        <button class="point-remove" type="button" onclick="event.stopPropagation(); hapusTitik(${i})">&times;</button>
      </li>
    `)
    .join('');
}

// untuk mengambil matriks jarak jalan dari osrm (fallback ke haversine kalau error).
async function ambilMatriks() {
  const coords = titik.map((t) => `${t.lng.toFixed(6)},${t.lat.toFixed(6)}`).join(';');
  try {
    const res = await fetch(`https://router.project-osrm.org/table/v1/driving/${coords}?annotations=distance`);
    const data = await res.json();
    if (data.code !== 'Ok') throw new Error();

    sumber = 'osrm';
    return data.distances.map((row, i) =>
      row.map((m, j) => (i === j ? 0 : m != null ? m / 1000 : hitungHaversine(titik[i], titik[j])))
    );
  } catch {
    sumber = 'haversine';
    $('warning-banner').textContent = 'Layanan OSRM tidak terjangkau. Otomatis memakai jarak garis lurus (Haversine).';
    $('warning-banner').classList.remove('hidden');
    return buatMatriksHaversine(titik);
  }
}

// untuk mengambil garis rute jalan raya dari osrm (fallback garis lurus kalau error)
async function ambilGaris(urutan) {
  const list = urutan.map((i) => titik[i]);
  const lurus = list.slice(0, -1).map((a, i) => [[a.lat, a.lng], [list[i + 1].lat, list[i + 1].lng]]);
  if (sumber === 'haversine') return lurus;

  const coords = list.map((t) => `${t.lng.toFixed(6)},${t.lat.toFixed(6)}`).join(';');
  try {
    const res = await fetch(`https://router.project-osrm.org/route/v1/driving/${coords}?overview=full&geometries=geojson&steps=true`);
    const data = await res.json();
    if (data.code !== 'Ok') throw new Error();

    return data.routes[0].legs.map((leg, i) => {
      const jalur = [];
      leg.steps.forEach((s) => s.geometry.coordinates.forEach(([lng, lat]) => jalur.push([lat, lng])));
      return jalur.length >= 2 ? jalur : lurus[i];
    });
  } catch {
    return lurus;
  }
}

// untuk menjalankan algoritma sesuai urutan dan greedy, lalu menampilkannya.
async function jalankan(mode) {
  if (loading || titik.length < 3) return;
  if (hasil.sequential) return tampilinMode(mode);

  loading = true;
  $('loading-pill').classList.remove('hidden');
  $('btn-sequential').disabled = true;
  $('btn-greedy').disabled = true;

  matriks = await ambilMatriks();
  hasil.sequential = ruteSesuaiUrutan(titik, matriks);
  hasil.greedy = ruteGreedy(titik, matriks);
  garis.sequential = await ambilGaris(hasil.sequential.urutan);
  garis.greedy = await ambilGaris(hasil.greedy.urutan);

  loading = false;
  $('loading-pill').classList.add('hidden');
  tampilinSidebarTitik();
  tampilinMode(mode);
}

// untuk menampilkan rute terpilih di map + tabel hasil dan perbandingan
function tampilinMode(mode) {
  if (!hasil[mode]) return;
  modeAktif = mode;

  const isGreedy = mode === 'greedy';
  const aktif = hasil[mode];
  const banding = bandingkanRute(hasil.sequential, hasil.greedy);

  gambarMarker(aktif.urutan);
  gambarRute(garis[mode], aktif.ruas);

  // untuk update tab dan ringkasan.
  $('results-section').classList.remove('hidden');
  $('btn-graph-modal').disabled = false;
  $('tab-sequential-km').textContent = hasil.sequential.totalKm.toFixed(2) + ' km';
  $('tab-greedy-km').textContent = hasil.greedy.totalKm.toFixed(2) + ' km';
  $('tab-sequential').classList.toggle('is-active', !isGreedy);
  $('tab-greedy').classList.toggle('is-active', isGreedy);

  $('active-mode-badge').textContent = isGreedy ? 'Otomatis (Greedy)' : 'Sesuai Urutan';
  $('active-mode-badge').classList.toggle('mode-pill--blue', !isGreedy);
  $('active-mode-desc').textContent = isGreedy
    ? 'Dari posisi saat ini selalu menuju titik tujuan yang paling dekat lebih dulu.'
    : 'Mengunjungi titik tujuan tepat sesuai urutan yang Anda klik di peta.';
  $('active-total-km').textContent = aktif.totalKm.toFixed(2) + ' km';
  $('map-floating-text').textContent =
    `Mode ${isGreedy ? 'Greedy' : 'Sesuai Urutan'} · Total ${aktif.totalKm.toFixed(2)} km (${sumber.toUpperCase()})`;

  // untuk urutan kunjungan (A -> T1 -> T2 ... dst).
  $('visit-sequence').innerHTML = aktif.urutan
    .map((idx) => `<span class="seq-chip ${titik[idx].isOrigin ? 'seq-chip--origin' : ''}">${titik[idx].kode}</span>`)
    .join('<span class="seq-arrow">&rarr;</span>');

  // untuk tabel jarak tiap ruas.
  $('segments-tbody').innerHTML = aktif.ruas
    .map((r, i) => `
      <tr>
        <td><span class="seg-dot" style="background:${WARNA[i % WARNA.length]};"></span>Ruas ${i + 1}</td>
        <td>${r.dariLabel} &rarr; ${r.keLabel}</td>
        <td class="num-col"><strong>${r.jarak.toFixed(2)} km</strong></td>
      </tr>
    `)
    .join('');

  // untuk tabel perbandingan mode.
  const teksSeq = hasil.sequential.urutan.map((i) => titik[i].kode).join(' → ');
  const teksGrd = hasil.greedy.urutan.map((i) => titik[i].kode).join(' → ');
  $('comparison-tbody').innerHTML = `
    <tr class="${banding.pemenang === 'sequential' ? 'compare-row--winner' : ''}">
      <td><strong>Sesuai Urutan</strong></td><td>${teksSeq}</td><td class="num-col"><strong>${hasil.sequential.totalKm.toFixed(2)} km</strong></td>
    </tr>
    <tr class="${banding.pemenang === 'greedy' ? 'compare-row--winner' : ''}">
      <td><strong>Otomatis (Greedy)</strong></td><td>${teksGrd}</td><td class="num-col"><strong>${hasil.greedy.totalKm.toFixed(2)} km</strong></td>
    </tr>
  `;

  const badge = $('comparison-badge');
  if (banding.pemenang === 'greedy') {
    badge.className = 'delta-badge';
    badge.textContent = `Hemat ${banding.persen.toFixed(1)}%`;
    $('comparison-note').textContent = `Algoritma Greedy lebih pendek ${banding.selisih.toFixed(2)} km dibanding urutan input Anda.`;
  } else if (banding.pemenang === 'tie') {
    badge.className = 'delta-badge delta-badge--neutral';
    badge.textContent = 'Sama Panjang';
    $('comparison-note').textContent = 'Urutan yang Anda pilih sudah sama panjangnya dengan hasil Greedy.';
  } else {
    badge.className = 'delta-badge delta-badge--blue';
    badge.textContent = `Input lebih pendek ${Math.abs(banding.selisih).toFixed(2)} km`;
    $('comparison-note').textContent = 'Greedy memilih terdekat di tiap langkah, jadi kadang urutan manual bisa lebih pendek.';
  }
}

// untuk menampilkan garis rute berwarna dan label km di map.
function gambarRute(daftarGaris, daftarRuas) {
  hentiAnimasi();
  layerRute.clearLayers();

  const semuaTitikGaris = [];
  daftarGaris.forEach((g, i) => {
    const warna = WARNA[i % WARNA.length];
    const r = daftarRuas[i];
    semuaTitikGaris.push(...g);

    L.polyline(g, { color: '#ffffff', weight: 8, opacity: 0.9 }).addTo(layerRute);
    L.polyline(g, { color: warna, weight: 4.8, dashArray: sumber === 'haversine' ? '8, 8' : null })
      .bindTooltip(`<b>Ruas ${i + 1}:</b> ${r.dariLabel} &rarr; ${r.keLabel}<br><b>${r.jarak.toFixed(2)} km</b>`, { sticky: true })
      .addTo(layerRute);

    const tengah = g[Math.floor(g.length / 2)];
    const icon = L.divIcon({
      className: 'segment-label-wrapper',
      html: `<div class="segment-pill" style="--seg-color:${warna};"><span class="segment-pill__dot"></span>${r.jarak.toFixed(2)} km</div>`,
      iconSize: [0, 0],
    });
    L.marker(tengah, { icon, interactive: false, zIndexOffset: 300 }).addTo(layerRute);
  });

  if (semuaTitikGaris.length > 1) map.fitBounds(L.latLngBounds(semuaTitikGaris), { padding: [56, 56], maxZoom: 16 });
  mulaiAnimasi(daftarGaris);
}

// untuk mematikan animasi titik bergerak.
function hentiAnimasi() {
  cancelAnimationFrame(animTimer);
  animTimer = null;
  if (titikJalan) map.removeLayer(titikJalan);
  titikJalan = null;
}

// untuk animasi titik bulat yang smooth (60fps) dan loop menyusuri rute
function mulaiAnimasi(daftarGaris) {
  // untuk menggabungkan semua koordinat dan membuang titik kembar yang bersebelahan.
  const jalur = [];
  daftarGaris.forEach((g) => {
    g.forEach((pt) => {
      const terakhir = jalur[jalur.length - 1];
      if (!terakhir || terakhir[0] !== pt[0] || terakhir[1] !== pt[1]) {
        jalur.push(pt);
      }
    });
  });
  if (jalur.length < 2) return;

  // untuk menghitung total panjang rute biar kecepatan gerak selalu rata
  let totalPanjang = 0;
  for (let k = 0; k < jalur.length - 1; k++) {
    totalPanjang += Math.hypot(jalur[k + 1][0] - jalur[k][0], jalur[k + 1][1] - jalur[k][1]);
  }
  if (totalPanjang === 0) return;

  const icon = L.divIcon({
    className: 'moving-dot-wrapper',
    html: '<div class="moving-dot"><span class="moving-dot__ring"></span></div>',
    iconSize: [16, 16],
    iconAnchor: [8, 8],
  });
  titikJalan = L.marker(jalur[0], { icon, interactive: false, zIndexOffset: 1500 }).addTo(map);

  const kecepatan = totalPanjang / 8000; // untuk 1 putaran penuh sekitar 8 detik
  let i = 0;
  let maju = 0;
  let waktuLalu = null;

  function gerak(waktuSekarang) {
    if (!titikJalan) return;
    if (waktuLalu === null) waktuLalu = waktuSekarang;

    const dt = Math.max(0, Math.min(50, waktuSekarang - waktuLalu));
    waktuLalu = waktuSekarang;
    maju += kecepatan * dt;

    // untuk menggeser posisi titik secara mulus di antara titik jalur[i] dan jalur[i+1]
    while (i < jalur.length - 1) {
      const panjang = Math.hypot(jalur[i + 1][0] - jalur[i][0], jalur[i + 1][1] - jalur[i][1]);
      if (panjang === 0) {
        i++;
        continue;
      }
      if (maju <= panjang) {
        const rasio = maju / panjang;
        const lat = jalur[i][0] + (jalur[i + 1][0] - jalur[i][0]) * rasio;
        const lng = jalur[i][1] + (jalur[i + 1][1] - jalur[i][1]) * rasio;
        titikJalan.setLatLng([lat, lng]);
        break;
      }
      maju -= panjang;
      i++;
    }

    // untuk mengulang dari awal kalau sudah sampai titik tujuan terakhir.
    if (i >= jalur.length - 1) {
      i = 0;
      maju = 0;
    }

    animTimer = requestAnimationFrame(gerak);
  }

  animTimer = requestAnimationFrame(gerak);
}

// untuk membuka modal visualisasi graph SVG dan matriks jarak
function bukaModal() {
  const aktif = hasil[modeAktif];
  if (!aktif) return;

  $('graph-mode-label').textContent = modeAktif === 'greedy' ? 'Otomatis (Greedy)' : 'Sesuai Urutan';
  $('matrix-source-badge').textContent = sumber === 'osrm' ? 'Jarak Jalan (OSRM)' : 'Jarak Haversine';

  // untuk menandai sisi yang dipakai rute aktif.
  const edgeAktif = {};
  aktif.ruas.forEach((r, i) => (edgeAktif[`${r.dari}-${r.ke}`] = WARNA[i % WARNA.length]));

  // untuk membuat gambar graph lingkaran memakai SVG.
  const n = titik.length;
  const pos = titik.map((_, i) => {
    const sudut = -Math.PI / 2 + (2 * Math.PI * i) / n;
    return { x: 180 + 105 * Math.cos(sudut), y: 145 + 105 * Math.sin(sudut) };
  });

  let garisDasar = '';
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      garisDasar += `<line x1="${pos[i].x}" y1="${pos[i].y}" x2="${pos[j].x}" y2="${pos[j].y}" stroke="#cbd5e1" stroke-dasharray="3 3" />`;
    }
  }

  const garisAktif = aktif.ruas.map((r, i) => {
    const a = pos[r.dari], b = pos[r.ke], w = WARNA[i % WARNA.length];
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    return `
      <line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="${w}" stroke-width="3" />
      <rect x="${mx - 20}" y="${my - 9}" width="40" height="18" rx="9" fill="#fff" stroke="${w}" />
      <text x="${mx}" y="${my + 3.5}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#09090b">${r.jarak.toFixed(1)}</text>
    `;
  }).join('');

  const bulatan = titik.map((t, i) => `
    <circle cx="${pos[i].x}" cy="${pos[i].y}" r="18" fill="${t.isOrigin ? '#16a34a' : '#2563eb'}" stroke="#fff" stroke-width="3" />
    <text x="${pos[i].x}" y="${pos[i].y + 4}" text-anchor="middle" font-size="12" font-weight="700" fill="#fff">${t.kode}</text>
  `).join('');

  $('graph-svg-container').innerHTML = `<svg viewBox="0 0 360 290">${garisDasar}${garisAktif}${bulatan}</svg>`;

  // membuat tabel matriks jarak NxN.
  const head = titik.map((t) => `<th>${t.kode}</th>`).join('');
  const body = matriks.map((row, i) => `
    <tr>
      <th>${titik[i].kode}</th>
      ${row.map((v, j) => (i === j ? '<td class="matrix-cell--diag">0</td>' : `<td class="${edgeAktif[`${i}-${j}`] ? 'matrix-cell--active' : ''}">${v.toFixed(2)}</td>`)).join('')}
    </tr>
  `).join('');

  $('matrix-table-container').innerHTML = `<table class="matrix-table"><thead><tr><th>Dari \\ Ke</th>${head}</tr></thead><tbody>${body}</tbody></table>`;
  $('graph-modal').classList.remove('hidden');
}

// memasang event klik di tombol.
$('btn-sequential').onclick = () => jalankan('sequential');
$('btn-greedy').onclick = () => jalankan('greedy');
$('tab-sequential').onclick = () => tampilinMode('sequential');
$('tab-greedy').onclick = () => tampilinMode('greedy');
$('btn-reset').onclick = resetSemua;
$('btn-graph-modal').onclick = bukaModal;
$('btn-close-modal').onclick = () => $('graph-modal').classList.add('hidden');
$('graph-modal').onclick = (e) => { if (e.target === $('graph-modal')) $('graph-modal').classList.add('hidden'); };

tampilinSidebarTitik();
