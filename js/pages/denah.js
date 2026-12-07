/* Denah & Penempatan Duduk — editor visual, isi otomatis, kursi ganda, FINAL → cetak label
   v1.4: tampilan aula mengikuti denah referensi (panggung senat, sofa VVIP kiri-kanan, karpet merah, blok audience
   dengan sekat jalan & lorong 4|4, aisle samping, area kamera, pintu) — tetap bisa dikustom lewat Tata letak. */
App.page('denah', async function (view) {
  const { esc, API, SWR, Sesi, Store, modal, konfirmasi, toast } = SW, { ic, pill, kosong } = UI;
  if (App.perluKegiatan(view)) return;
  const edit = App.boleh('denah', Sesi.is('SUPERADMIN', 'KOORDINATOR')) && !App.arsip() && (!App.boot.modulMode || Sesi.is('SUPERADMIN'));
  let D = null, sel = null, pilihOrang = null, modeTampil = 'duduk', cari = '', zoom = Store.get('denah_zoom', '') === 'zl' ? 'zl' : '';
  const ZW = { VVIP: 'VVIP', VIP: 'VIP & Dosen', DOSEN: 'Dosen', WISUDAWAN: 'Wisudawan (Ikhwan)', WISUDAWATI: 'Wisudawati (Akhwat)', PENDAMPING: 'Pendamping', UMUM: 'Tamu Umum', PANITIA: 'Panitia', SENAT: 'Senat', KOSONG: 'Cadangan' };
  const SISI = [['panggung', 'Panggung'], ['depan-kiri', 'Depan kiri (sofa)'], ['depan-kanan', 'Depan kanan (sofa)'], ['kiri', 'Kiri (akhwat)'], ['kanan', 'Kanan (ikhwan)'], ['belakang', 'Belakang']];
  const RUANG0 = { judul: 'SIDANG SENAT TERBUKA', sub: 'WISUDA SARJANA', karpet: true, aisle: true, kamera: true, pintu: 'Pintu Masuk / Belakang' };
  view.innerHTML = '<div class="card row mb" style="padding:14px" data-top></div><div class="grid g-hp1" style="grid-template-columns:minmax(0,1fr) 320px;align-items:start" data-grid><div class="card" data-map style="min-width:0">' + UI.skeleton(10) + '</div><div class="col" data-side></div></div>';
  const elTop = view.querySelector('[data-top]'), elMap = view.querySelector('[data-map]'), elSide = view.querySelector('[data-side]');
  if (window.innerWidth < 1000) view.querySelector('[data-grid]').style.gridTemplateColumns = 'minmax(0,1fr)';
  const peserta = () => D.peserta, pById = () => { const m = {}; D.peserta.forEach((p) => m[p.jenis + ':' + p.id] = p); return m; };
  function namaKursi(k, P) {
    if (k.PenghuniJenis === 'PENDAMPING') { const w = P['WISUDAWAN:' + k.PenghuniID]; return k.Label || ('Ortu ' + (w ? w.nama.split(' ')[0] : '')); }
    const p = P[k.PenghuniJenis + ':' + k.PenghuniID]; return p ? p.nama : (k.Label || '');
  }
  function render() {
    const P = pById(), st = D.stat, final = D.denah.Status === 'FINAL';
    elTop.innerHTML = '<div class="seg"><button data-mt="duduk" class="' + (modeTampil === 'duduk' ? 'on' : '') + '">' + ic('event_seat') + ' Mode Duduk</button><button data-mt="prosesi" class="' + (modeTampil === 'prosesi' ? 'on' : '') + '">' + ic('alt_route') + ' Mode Prosesi</button></div>' +
      (final ? pill('STATUS: FINAL', 'ok') : pill('DRAFT', 'warn')) + (st.ganda.length ? pill(st.ganda.length + ' kursi ganda', 'bad') : pill('0 kursi ganda', 'mute')) + '<span class="small muted">Terisi ' + st.terisi + '/' + st.kapasitas + ' · ' + st.belum + ' peserta belum dapat kursi</span><span class="sp"></span>' +
      (edit && !final ? '<button class="btn sm" data-a="layout">' + ic('dashboard_customize') + 'Tata letak</button><button class="btn sm" data-a="auto">' + ic('stars') + 'Isi otomatis</button><button class="btn sm" data-a="clear">' + ic('mop') + 'Kosongkan</button>' : '') +
      (App.boleh('studio', Sesi.is('SUPERADMIN', 'KOORDINATOR', 'PEGAWAI'), 'baca') ? '<a class="btn sm" href="#/studio?jenis=LABEL">' + ic('print') + 'Cetak Label (24/A4)</a>' : '') +
      (edit ? (final ? '<button class="btn sm" data-a="draft">' + ic('lock_open') + 'Buka kunci</button>' : '<button class="btn sm primary" data-a="final">' + ic('lock') + 'Tandai Final</button>') : '');
    const blok = (D.layout.blok || []), kursi = D.kursi, perBlok = {}, R = Object.assign({}, RUANG0, D.layout.ruang || {});
    kursi.forEach((k) => (perBlok[k.Blok] = perBlok[k.Blok] || []).push(k));
    const ganda = {}; st.ganda.forEach((g) => ganda[g] = 1);
    const urutMaju = {}; peserta().forEach((p) => { if (p.jenis === 'WISUDAWAN') urutMaju[p.id] = p.urut; });
    const seatHtml = (k) => {
      const nm = namaKursi(k, P), isi = !!(k.PenghuniID || k.Label);
      const r = k.Kode.split('-')[1] || k.Kode;
      return '<button class="seat ' + (isi ? 'isi ' : '') + (sel === k.KursiID ? 'sel ' : '') + (ganda[k.Kode] ? 'ganda ' : '') + '" data-k="' + k.KursiID + '" title="' + esc(k.Kode + (nm ? ' · ' + nm : ' · kosong')) + '"><b>' + esc(r) + (modeTampil === 'prosesi' && k.PenghuniJenis === 'WISUDAWAN' && urutMaju[k.PenghuniID] < 9999 ? ' #' + urutMaju[k.PenghuniID] : '') + '</b><span>' + esc(nm || (modeTampil === 'prosesi' ? '' : '—')) + '</span></button>';
    };
    const barisHtml = (b) => {
      const ks = perBlok[b.id] || [], kol = Number(b.kolom) || 1, cel = Number(b.celah) || 0; let h = '';
      for (let r = 0; r * kol < ks.length; r++) h += '<div class="brs">' + ks.slice(r * kol, (r + 1) * kol).map((k, c) => (cel && c > 0 && c % cel === 0 ? '<i class="gap"></i>' : '') + seatHtml(k)).join('') + '</div>';
      return h;
    };
    const blokHtml = (b) => '<div class="blok z-' + b.zona + (b.jenis === 'sofa' ? ' sofa' : '') + '"><h4><span>' + esc(b.nama) + '</span><span class="muted tiny">' + b.baris + '×' + b.kolom + '</span></h4>' + barisHtml(b) + '</div>';
    const tumpuk = (list) => list.map(blokHtml).join('<div class="sekat">Sekat jalan</div>');
    const sisiHtml = (depan, list) => (depan.length ? '<div class="depan">' + depan.map(blokHtml).join('') + '</div>' : '') + tumpuk(list);
    const by = (s) => blok.filter((b) => (b.sisi || 'belakang') === s);
    const pg = by('panggung'), dki = by('depan-kiri'), dka = by('depan-kanan'), ki = by('kiri'), ka = by('kanan'), bl = blok.filter((b) => ['panggung', 'depan-kiri', 'depan-kanan', 'kiri', 'kanan'].indexOf(b.sisi) === -1);
    const prosesi = modeTampil === 'prosesi';
    const lama = D.layout.versi !== 2;
    elMap.innerHTML = (lama && edit && !final ? '<div class="notice info small mb">' + ic('info') + '<div style="flex:1">Denah ini masih memakai tata letak lama. Ganti ke tata letak aula referensi (sofa VVIP, karpet merah, blok kiri akhwat & kanan ikhwan)?</div><button class="btn sm" data-a="pakaiRef">' + ic('dashboard_customize') + 'Pakai tata letak referensi</button></div>' : '') +
      '<div class="row sb mb"><span class="small b" style="letter-spacing:.1em">' + ic('north') + ' PANGGUNG / SISI DEPAN</span><span class="row" style="gap:8px"><span class="pill mute">Kapasitas ' + st.kapasitas + '</span><span class="seg" data-nodd><button data-z="" class="' + (zoom !== 'zl' ? 'on' : '') + '" title="Seluruh denah muat di layar">' + ic('zoom_out') + ' Muat layar</button><button data-z="zl" class="' + (zoom === 'zl' ? 'on' : '') + '" title="Perbesar (nama lebih jelas, geser ke samping)">' + ic('zoom_in') + ' Perbesar</button></span></span></div>' +
      '<div class="hall-wrap"><div class="hall ' + zoom + '">' +
      '<div class="hall-stage"><div class="ttl">' + esc(R.judul) + '</div><div class="sub">' + esc(R.sub) + '</div>' + (pg.length ? pg.map((b) => '<div class="tiny" style="color:#bbb;margin-top:8px">' + esc(b.nama) + '</div>' + barisHtml(b)).join('') : '<div class="small" style="color:#999;padding:10px">Tidak ada blok panggung</div>') +
      '<div class="chipset" style="justify-content:center;margin-top:8px"><span class="chip">Podium Sambutan</span><span class="chip" style="background:#B52603;color:#fff">Area Pemindahan Tali Toga</span><span class="chip">Podium MC & Doa</span></div><div class="bunga"></div></div>' +
      '<div class="hall-body' + (R.aisle ? '' : ' no-aisle') + (R.karpet ? '' : ' no-karpet') + '">' +
      '<div class="hall-aisle">' + (R.aisle ? 'Aisle samping' : '') + '</div>' +
      '<div class="hall-side">' + sisiHtml(dki, ki) + '</div>' +
      (R.karpet ? '<div class="hall-karpet"><div class="lbl">' + (prosesi ? '↑ Alur prosesi wisudawan ↑' : 'Karpet merah') + '</div>' + (R.kamera ? '<div class="hall-kamera" title="Area Kamera / Dokumentasi">' + ic('videocam') + '<br>Kamera' + (zoom === 'zl' ? ' / Dokumentasi' : '') + '</div>' : '') + '</div>' : '<div></div>') +
      '<div class="hall-side">' + sisiHtml(dka, ka) + '</div>' +
      '<div class="hall-aisle">' + (R.aisle ? 'Aisle samping' : '') + '</div></div>' +
      (bl.length ? '<div class="hall-belakang">' + tumpuk(bl) + '</div>' : '') +
      (!R.karpet && R.kamera ? '<div class="hall-door" style="background:#FFE9E3">' + ic('videocam') + ' Area Kamera / Dokumentasi</div>' : '') +
      '<div class="hall-door">' + ic('door_front') + ' ' + esc(R.pintu || 'Pintu Masuk') + '</div></div></div>' +
      '<div class="legend">' + Object.keys(ZW).filter((z) => blok.some((b) => b.zona === z)).map((z) => '<span><i class="z-' + z + '" style="border:1px solid #ccc"></i>' + ZW[z] + '</span>').join('') + '</div>' +
      (window.innerWidth < 1000 ? '<div class="tiny muted mt">' + ic('swipe') + ' Geser denah ke samping untuk melihat seluruh ruangan.</div>' : '');
    renderSide();
  }
  function renderSide() {
    const P = pById(), k = D.kursi.find((x) => x.KursiID === sel), final = D.denah.Status === 'FINAL';
    let h = '';
    if (k) {
      const nm = namaKursi(k, P), p = k.PenghuniJenis === 'PENDAMPING' ? P['WISUDAWAN:' + k.PenghuniID] : P[k.PenghuniJenis + ':' + k.PenghuniID];
      h += '<div class="card"><div class="row sb"><span class="pill coral">' + esc(k.Kode) + '</span>' + pill(ZW[k.Zona] || k.Zona, 'lilac') + '</div><h3 style="margin:12px 0 2px">' + esc(nm || 'Kursi kosong') + '</h3><div class="small muted">' + esc(k.PenghuniJenis === 'PENDAMPING' ? 'Pendamping ' + (p ? p.nama : '') : p ? p.sub || p.kategori : 'Belum terisi') + '</div>' +
        (edit && !final ? '<div class="grid g2 mt"><button class="btn sm" data-s="pindah"' + (k.PenghuniID ? '' : ' disabled') + '>' + ic('swap_horiz') + 'Pindahkan</button><button class="btn sm danger" data-s="kosong"' + (k.PenghuniID || k.Label ? '' : ' disabled') + '>' + ic('person_remove') + 'Kosongkan</button></div><button class="btn sm block mt" data-s="label">' + ic('label') + 'Isi label manual</button>' : '') + '</div>';
    }
    const belum = peserta().filter((p) => !p.kursi && p.jenis !== 'SENAT' && (!cari || (p.nama + ' ' + p.sub).toLowerCase().indexOf(cari) > -1));
    h += '<div class="card"><div class="row sb"><b>' + ic('person_add') + ' Belum Dapat Kursi</b>' + pill(peserta().filter((p) => !p.kursi && p.jenis !== 'SENAT').length + ' orang', 'yellow') + '</div><p class="small muted" style="margin:6px 0 10px">' + (edit ? (final ? 'Denah FINAL — buka kunci untuk mengubah.' : 'Klik nama lalu klik kursi kosong (atau seret ke kursi).') : 'Hanya Koordinator Umum yang dapat mengatur kursi.') + '</p><input class="inp sm" placeholder="Cari nama atau NIM…" data-cari value="' + esc(cari) + '"><div class="col" style="gap:6px;margin-top:10px;max-height:340px;overflow:auto">' +
      (belum.slice(0, 80).map((p) => '<div class="row" draggable="' + (edit && !final) + '" data-p="' + p.jenis + ':' + p.id + '" style="padding:8px 10px;border-radius:10px;background:' + (pilihOrang === p.jenis + ':' + p.id ? '#FFD35C' : '#F7F5EF') + ';cursor:' + (edit && !final ? 'pointer' : 'default') + ';gap:8px"><span class="ms" style="color:#A3A199">drag_indicator</span><div style="flex:1;min-width:0"><b class="small" style="display:block">' + esc(p.nama) + '</b><span class="tiny muted">' + esc(p.kategori + (p.sub ? ' · ' + p.sub : '')) + '</span></div></div>').join('') || '<div class="small muted">Semua peserta sudah mendapat kursi ✔</div>') + '</div></div>';
    h += '<div class="card cream"><b>' + ic('checklist') + ' Catatan Protokoler</b><ul class="small" style="padding-left:18px;margin:8px 0 0">' + (D.layout.catatan || []).map((c) => '<li>' + esc(c) + '</li>').join('') + '</ul></div>';
    elSide.innerHTML = h;
  }
  async function assign(kursiId, key, label, tukar) {
    const [jenis, id] = key ? key.split(':') : ['', ''];
    const r = await API.write('denah.assign', { KursiID: kursiId, PenghuniJenis: jenis, PenghuniID: id, Label: label || '', tukar: !!tukar }, { silent: true });
    if (r.success) { toast(r.message, 'ok'); pilihOrang = null; muat(true); }
  }
  elMap.addEventListener('click', (e) => {
    const z = e.target.closest('[data-z]'); if (z) { zoom = z.dataset.z; Store.set('denah_zoom', zoom); render(); return; }
    const pr = e.target.closest('[data-a="pakaiRef"]'); if (pr) { editorLayout(true); return; }
    const s = e.target.closest('[data-k]'); if (!s) return;
    const k = D.kursi.find((x) => x.KursiID === s.dataset.k);
    if (pilihOrang && edit && D.denah.Status !== 'FINAL') { assign(k.KursiID, pilihOrang, '', true); return; }
    sel = k.KursiID; render();
  });
  elMap.addEventListener('dragover', (e) => { const s = e.target.closest('[data-k]'); if (s) { e.preventDefault(); s.classList.add('drop'); } });
  elMap.addEventListener('dragleave', (e) => { const s = e.target.closest('[data-k]'); if (s) s.classList.remove('drop'); });
  elMap.addEventListener('drop', (e) => { const s = e.target.closest('[data-k]'); if (!s) return; e.preventDefault(); const key = e.dataTransfer.getData('text/plain'); if (key) assign(s.dataset.k, key, '', true); });
  elSide.addEventListener('dragstart', (e) => { const p = e.target.closest('[data-p]'); if (p) e.dataTransfer.setData('text/plain', p.dataset.p); });
  elSide.addEventListener('input', SW.debounce((e) => { if (e.target.matches('[data-cari]')) { cari = e.target.value.toLowerCase(); renderSide(); const i = elSide.querySelector('[data-cari]'); i.focus(); i.selectionStart = i.value.length; } }, 250));
  elSide.addEventListener('click', async (e) => {
    const p = e.target.closest('[data-p]'); if (p && edit && D.denah.Status !== 'FINAL') { pilihOrang = pilihOrang === p.dataset.p ? null : p.dataset.p; renderSide(); if (pilihOrang) toast('Sekarang klik kursi tujuan di denah.', 'info'); return; }
    const b = e.target.closest('[data-s]'); if (!b) return; const k = D.kursi.find((x) => x.KursiID === sel);
    if (b.dataset.s === 'kosong') assign(k.KursiID, '', '');
    if (b.dataset.s === 'pindah') { pilihOrang = k.PenghuniJenis + ':' + k.PenghuniID; toast('Klik kursi tujuan. Penghuni kursi tujuan (bila ada) akan ditukar.', 'info'); }
    if (b.dataset.s === 'label') { const v = prompt('Label kursi (mis. "Cadangan Panitia", "Ortu Fulan"):', k.Label || ''); if (v != null) assign(k.KursiID, '', v); }
  });
  elTop.addEventListener('click', async (e) => {
    const mt = e.target.closest('[data-mt]'); if (mt) { modeTampil = mt.dataset.mt; render(); return; }
    const b = e.target.closest('[data-a]'); if (!b) return;
    const a = b.dataset.a;
    if (a === 'auto') { const body = '<p>Isi kursi kosong sesuai zona: Senat → panggung, VVIP → sofa VVIP, VIP & Dosen → blok VIP/Dosen (bila ada), wisudawati (akhwat) & wisudawan (ikhwan) sesuai urutan banjar, pendamping di sisi wisudawan/wisudawatinya, tamu umum → blok umum.</p><label class="check"><input type="checkbox" data-timpa> Timpa penempatan yang sudah ada</label>'; const m = modal({ title: 'Isi Otomatis', body, buttons: [{ label: 'Batal' }, { label: 'Isi sekarang', cls: 'primary', onClick: async (mm) => { const r = await API.write('denah.autofill', { timpa: mm.body.querySelector('[data-timpa]').checked }); if (r.success) muat(true); } }] }); return m; }
    if (a === 'clear' && await konfirmasi('Kosongkan SEMUA kursi?', { bahaya: true, ya: 'Kosongkan' })) { await API.write('denah.clear', {}); muat(true); }
    if (a === 'final' && await konfirmasi('Tandai denah sebagai <b>FINAL</b>? Kursi terkunci dan label siap dicetak.' + (D.stat.ganda.length ? '<br><b style="color:#991B1B">Masih ada ' + D.stat.ganda.length + ' kursi ganda!</b>' : ''), { ya: 'Tandai Final' })) { await API.write('denah.setStatus', { Status: 'FINAL' }); muat(true); }
    if (a === 'draft' && await konfirmasi('Buka kunci denah (kembali ke Draft)?')) { await API.write('denah.setStatus', { Status: 'DRAFT' }); muat(true); }
    if (a === 'layout') editorLayout();
  });
  /* ---------------- editor tata letak (v1.4: posisi depan/sofa, bentuk kursi/sofa, lorong 4|4, urutan blok, elemen ruangan, templat referensi) */
  function editorLayout(pakaiTemplat) {
    let L = JSON.parse(JSON.stringify(pakaiTemplat && D.templat ? D.templat : D.layout));
    L.ruang = Object.assign({}, RUANG0, L.ruang || {});
    const body = document.createElement('div');
    const idBaru = () => { const ada = new Set(L.blok.map((b) => b.id)); for (const h of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') if (!ada.has(h)) return h; let n = 1; while (ada.has('B' + n)) n++; return 'B' + n; };
    const kap = () => L.blok.reduce((s, b) => s + (Number(b.baris) || 0) * (Number(b.kolom) || 0), 0);
    const gambar = () => {
      const R = L.ruang;
      body.innerHTML = (pakaiTemplat ? '<div class="notice info small mb">' + ic('info') + '<div>Templat aula referensi dimuat. Periksa lalu tekan <b>Simpan tata letak</b>. Kursi lama yang kodenya tidak ada di tata letak baru akan dikosongkan — jalankan <b>Isi otomatis</b> sesudahnya.</div></div>' : '') +
        '<div class="row mb" style="gap:8px"><button class="btn sm" data-ref>' + ic('dashboard_customize') + 'Pakai templat aula referensi</button><span class="sp"></span><button class="btn sm" data-add="kiri">' + ic('add') + 'Kelompok kiri</button><button class="btn sm" data-add="kanan">' + ic('add') + 'Kelompok kanan</button><button class="btn sm" data-add="belakang">' + ic('add') + 'Blok lain</button></div>' +
        '<div class="tbl-wrap"><table class="tbl compact lay-tbl"><thead><tr><th>Urut</th><th>Kode</th><th>Nama blok</th><th>Zona</th><th>Posisi</th><th>Bentuk</th><th>Baris</th><th>Kursi/baris</th><th>Lorong tiap</th><th></th></tr></thead><tbody>' + L.blok.map((b, i) => '<tr data-i="' + i + '"><td style="white-space:nowrap"><button class="btn xs" data-up' + (i ? '' : ' disabled') + ' title="Naik">' + ic('arrow_upward') + '</button><button class="btn xs" data-dn' + (i < L.blok.length - 1 ? '' : ' disabled') + ' title="Turun">' + ic('arrow_downward') + '</button></td>' +
          '<td><input class="inp sm" style="width:56px" data-f="id" value="' + esc(b.id) + '"></td><td><input class="inp sm" style="min-width:170px" data-f="nama" value="' + esc(b.nama) + '"></td>' +
          '<td><select class="inp sm" data-f="zona">' + Object.keys(ZW).map((z) => '<option value="' + z + '"' + (z === b.zona ? ' selected' : '') + '>' + ZW[z] + '</option>').join('') + '</select></td>' +
          '<td><select class="inp sm" data-f="sisi">' + SISI.map((s) => '<option value="' + s[0] + '"' + (s[0] === (b.sisi || 'belakang') ? ' selected' : '') + '>' + s[1] + '</option>').join('') + '</select></td>' +
          '<td><select class="inp sm" data-f="jenis"><option value="kursi"' + (b.jenis !== 'sofa' ? ' selected' : '') + '>Kursi</option><option value="sofa"' + (b.jenis === 'sofa' ? ' selected' : '') + '>Sofa</option></select></td>' +
          '<td><input class="inp sm" type="number" min="1" max="30" style="width:60px" data-f="baris" value="' + b.baris + '"></td><td><input class="inp sm" type="number" min="1" max="26" style="width:60px" data-f="kolom" value="' + b.kolom + '"></td>' +
          '<td><input class="inp sm" type="number" min="0" max="13" style="width:60px" data-f="celah" value="' + (Number(b.celah) || 0) + '" title="0 = tanpa lorong; 4 = lorong kecil setiap 4 kursi (4 | 4)"></td><td><button class="btn xs danger" data-del title="Hapus">' + ic('delete') + '</button></td></tr>').join('') + '</tbody></table></div>' +
        '<div class="small muted mt">Blok dengan posisi yang sama ditumpuk dari depan ke belakang sesuai <b>Urut</b>, dipisah <b>sekat jalan</b>. Kiri = banjar akhwat, kanan = banjar ikhwan. Kapasitas: <b data-kap>' + kap() + ' kursi</b>. Kursi yang masih ada tetap mempertahankan penghuninya.</div>' +
        '<div class="card cream mt" style="padding:14px"><b class="small">Elemen ruangan</b><div class="form mt" style="grid-template-columns:repeat(3,minmax(0,1fr))"><label class="field"><span>Tulisan panggung</span><input class="inp sm" data-r="judul" value="' + esc(R.judul) + '"></label><label class="field"><span>Sub judul</span><input class="inp sm" data-r="sub" value="' + esc(R.sub) + '"></label><label class="field"><span>Label pintu</span><input class="inp sm" data-r="pintu" value="' + esc(R.pintu) + '"></label></div>' +
        '<div class="chipset mt"><label class="chip check"><input type="checkbox" data-rb="karpet"' + (R.karpet ? ' checked' : '') + '>Karpet merah tengah</label><label class="chip check"><input type="checkbox" data-rb="aisle"' + (R.aisle ? ' checked' : '') + '>Aisle samping</label><label class="chip check"><input type="checkbox" data-rb="kamera"' + (R.kamera ? ' checked' : '') + '>Area kamera / dokumentasi</label></div></div>' +
        '<label class="field mt"><span>Catatan protokoler (satu per baris)</span><textarea class="inp" data-cat rows="3">' + esc((L.catatan || []).join('\n')) + '</textarea></label>';
    };
    gambar();
    body.addEventListener('input', (e) => {
      if (e.target.dataset.r) { L.ruang[e.target.dataset.r] = e.target.value; return; }
      if (e.target.dataset.rb) { L.ruang[e.target.dataset.rb] = e.target.checked; return; }
      if (e.target.matches('[data-cat]')) { L.catatan = e.target.value.split('\n').map((x) => x.trim()).filter(Boolean); return; }
      const tr = e.target.closest('[data-i]'); if (!tr || !e.target.dataset.f) return; const b = L.blok[tr.dataset.i], f = e.target.dataset.f;
      b[f] = ['baris', 'kolom', 'celah'].indexOf(f) > -1 ? Number(e.target.value) : e.target.value;
      const k = body.querySelector('[data-kap]'); if (k) k.textContent = kap() + ' kursi';
    });
    body.addEventListener('change', (e) => { if (e.target.dataset.rb) L.ruang[e.target.dataset.rb] = e.target.checked; });
    body.addEventListener('click', async (e) => {
      if (e.target.closest('[data-ref]')) { if (await konfirmasi('Ganti seluruh tata letak dengan templat aula referensi? (Belum tersimpan sampai Anda menekan Simpan.)')) { L = JSON.parse(JSON.stringify(D.templat)); L.ruang = Object.assign({}, RUANG0, L.ruang || {}); pakaiTemplat = true; gambar(); } return; }
      const ad = e.target.closest('[data-add]');
      if (ad) { const s = ad.dataset.add, n = L.blok.filter((b) => b.sisi === s).length + 1; L.blok.push(s === 'belakang' ? { id: idBaru(), nama: 'Blok baru', zona: 'UMUM', sisi: 'belakang', baris: 2, kolom: 10, jenis: 'kursi', celah: 5 } : { id: idBaru(), nama: (s === 'kiri' ? 'Kiri ' : 'Kanan ') + n + ' · ' + (s === 'kiri' ? 'Akhwat' : 'Ikhwan'), zona: 'PENDAMPING', sisi: s, baris: 2, kolom: 8, jenis: 'kursi', celah: 4 }); gambar(); return; }
      const tr = e.target.closest('[data-i]'); if (!tr) return; const i = Number(tr.dataset.i);
      if (e.target.closest('[data-del]')) { L.blok.splice(i, 1); gambar(); }
      else if (e.target.closest('[data-up]') && i > 0) { [L.blok[i - 1], L.blok[i]] = [L.blok[i], L.blok[i - 1]]; gambar(); }
      else if (e.target.closest('[data-dn]') && i < L.blok.length - 1) { [L.blok[i + 1], L.blok[i]] = [L.blok[i], L.blok[i + 1]]; gambar(); }
    });
    modal({ title: 'Tata Letak Denah', size: 'xwide', body, buttons: [{ label: 'Batal' }, { label: 'Simpan tata letak', cls: 'primary', onClick: async () => { const r = await API.write('denah.saveLayout', { layout: L }); if (!r.success) return false; muat(true); } }] });
  }
  const muat = (fresh) => SWR.load('denah.get', {}, (d, c, err) => { if (err) { elMap.innerHTML = kosong('Gagal memuat denah', esc(err.message), 'error'); return; } D = d; render(); }, { maxAge: 10000, fresh });
  await muat();
});
