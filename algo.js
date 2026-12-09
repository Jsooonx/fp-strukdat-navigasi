// untuk menghitung jarak garis lurus antara 2 titik koordinat (lat = lintang, lng= bujur) dalam satuan km.
// sebagai fallback kalau server OSRM down/internet lambat.
function hitungHaversine(p1, p2) {
  if (p1.lat === p2.lat && p1.lng === p2.lng) return 0;

  const R = 6371;
  const dLat = ((p2.lat - p1.lat) * Math.PI) / 180;
  const dLng = ((p2.lng - p1.lng) * Math.PI) / 180;
  const lat1 = (p1.lat * Math.PI) / 180;
  const lat2 = (p2.lat * Math.PI) / 180;

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);

  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// mengubah daftar titik menjadi matriks jarak (adjacency matrix) 2 dimensi berukuran n x n.
// cara baca matriks [i][j] = jarak dari titik ke-i ke titik ke-j.
function buatMatriksHaversine(titik) {
  const n = titik.length;
  const matriks = [];

  for (let i = 0; i < n; i++) {
    matriks[i] = [];
    for (let j = 0; j < n; j++) {
      matriks[i][j] = i === j ? 0 : hitungHaversine(titik[i], titik[j]);
    }
  }

  return matriks;
}

// untuk menghitung rute mode 1 (sesuai urutan) dan mengunjungi titik sesuai urutan klik user.
function ruteSesuaiUrutan(titik, matriks) {
  const urutan = [];
  const ruas = [];
  let totalKm = 0;

  for (let i = 0; i < titik.length; i++) {
    urutan.push(i);
  }

  for (let i = 0; i < urutan.length - 1; i++) {
    const dari = urutan[i];
    const ke = urutan[i + 1];
    const jarak = matriks[dari][ke];

    ruas.push({
      dari: dari,
      ke: ke,
      dariLabel: titik[dari].label,
      keLabel: titik[ke].label,
      jarak: jarak,
    });
    totalKm += jarak;
  }

  return { mode: 'sequential', urutan: urutan, ruas: ruas, totalKm: totalKm };
}

// untuk menghitung rute mode 2 (greedy), mengabaikan urutan klik user dan selalu memilih titik tujuan terdekat yang belum dikunjungi.
function ruteGreedy(titik, matriks) {
  const n = titik.length;
  const sudahDikunjungi = new Array(n).fill(false);

  let sekarang = 0; // mulai dari titik awal (A)
  sudahDikunjungi[0] = true;

  const urutan = [0];
  const ruas = [];
  let totalKm = 0;

  // mengulangi sebanyak jumlah tujuan (n-1) kali.
  for (let langkah = 1; langkah < n; langkah++) {
    let terdekat = -1;
    let jarakMin = Infinity;

    // mengecek semua titik yang belum dikunjungi.
    for (let i = 1; i < n; i++) {
      if (!sudahDikunjungi[i] && matriks[sekarang][i] < jarakMin) {
        jarakMin = matriks[sekarang][i];
        terdekat = i;
      }
    }

    ruas.push({
      dari: sekarang,
      ke: terdekat,
      dariLabel: titik[sekarang].label,
      keLabel: titik[terdekat].label,
      jarak: jarakMin,
    });

    totalKm += jarakMin;
    urutan.push(terdekat);
    sudahDikunjungi[terdekat] = true;
    sekarang = terdekat;
  }

  return { mode: 'greedy', urutan: urutan, ruas: ruas, totalKm: totalKm };
}

// untuk membandingkan total jarak sesuai urutan vs greedy.
function bandingkanRute(hasilUrutan, hasilGreedy) {
  const selisih = hasilUrutan.totalKm - hasilGreedy.totalKm;
  const persen = hasilUrutan.totalKm > 0 ? (selisih / hasilUrutan.totalKm) * 100 : 0;

  let pemenang = 'tie';
  if (selisih > 0.001) pemenang = 'greedy';
  else if (selisih < -0.001) pemenang = 'sequential';

  return { selisih: selisih, persen: persen, pemenang: pemenang };
}
