/* Scan QR — v1.4: Hadir + Snack (1× scan = keduanya) / Makan / Foto. 1 orang 1 QR, tiap layanan sah 1×.
   Centang Manual: petugas mencentang satu per satu dari daftar (bila QR/kamera bermasalah) setelah memastikan identitas;
   nama petugas & metode "Centang manual" tercatat di Rekap Scan. Antrean offline otomatis. */
App.page('scan', async function (view) {
  const { esc, API, Sesi, Store, modal, toast, lib, uid, debounce } = SW, { ic, pill } = UI;
  if (App.perluKegiatan(view)) return;
  const JENIS = [['HADIR', 'Hadir + Snack', 'how_to_reg'], ['MAKAN', 'Makan', 'restaurant'], ['FOTO', 'Foto', 'photo_camera']];
  const PAKET = { HADIR: ['HADIR', 'SNACK'], MAKAN: ['MAKAN'], FOTO: ['FOTO'] };
  const NAMA_J = { HADIR: 'kehadiran + snack', MAKAN: 'makan', FOTO: 'foto' };
  let jenis = Store.get('scan_jenis', 'HADIR'); if (!PAKET[jenis]) jenis = 'HADIR';   // mode SNACK lama → Hadir + Snack
  let cara = Store.get('scan_cara', 'qr'), scanner = null, aktif = false, terakhir = { kode: '', t: 0 }, idx = Store.get('scanidx:' + Sesi.kid, null), stats = null;
  let fKat = '', fCari = '', fBelum = true, batas = 40;
  const QK = 'scanq:' + Sesi.kid; let antre = Store.get(QK, []);
  view.innerHTML = '<div style="max-width:620px;margin:0 auto"><div class="row sb mb"><div class="row"><span class="iconbtn" style="background:#FFE9E3">' + ic('qr_code_scanner') + '</span><div><b style="font-size:20px">Pos Pemindaian</b><div class="small muted">SIM Wisuda</div></div></div><span class="pill mint">' + ic('circle', 'fill') + ' ' + esc((Sesi.me.nama || '').split(' ')[0]) + '</span></div>' +
    '<div class="seg mb" style="display:flex;width:100%" data-j>' + JENIS.map((j) => '<button style="flex:1" data-v="' + j[0] + '">' + ic(j[2]) + ' ' + j[1] + '</button>').join('') + '</div>' +
    '<div class="seg mb" style="display:flex;width:100%" data-cara><button style="flex:1" data-c="qr">' + ic('qr_code_scanner') + ' Scan QR</button><button style="flex:1" data-c="manual">' + ic('checklist') + ' Centang Manual</button></div>' +
    '<div data-qr><div class="scanbox" data-box><div id="qr-reader"></div><i class="corner c1"></i><i class="corner c2"></i><i class="corner c3"></i><i class="corner c4"></i><i class="laser" data-laser style="display:none"></i><span class="modelbl" data-lbl></span><div data-start style="position:absolute;inset:0;display:grid;place-items:center;z-index:3"><button class="btn primary lg">' + ic('photo_camera') + 'Aktifkan Kamera</button></div></div>' +
    '<p class="small muted" style="text-align:center;margin:8px 0 14px">Arahkan kamera ke QR undangan, kartu panitia, tiket wisudawan, atau QR pendamping</p></div>' +
    '<div data-res></div><div data-man style="display:none"></div>' +
    '<div class="grid g2 mt"><div class="card cream" style="padding:14px"><div class="small muted">Total tercatat · <span data-lj></span></div><div style="font-size:28px;font-weight:700" class="num" data-tot>–</div></div><div class="card cream" style="padding:14px"><div class="small muted">Status jaringan</div><div class="b small" data-net>–</div></div></div>' +
    '<div class="card mt" data-log><b>Scan terakhir</b><div data-loglist class="col small" style="margin-top:8px;gap:6px"></div></div></div>';
  const $ = (s) => view.querySelector(s);
  const tokOf = (kode) => String(kode).toUpperCase().replace(/.*[?&]T=([A-Z0-9]+).*/i, '$1').replace(/[^A-Z0-9]/g, '');
  const paketUntuk = (p) => PAKET[jenis].filter((j) => !p || !p.ly || p.ly.indexOf(j) > -1);   // pendamping: hanya layanan yang diizinkan
  const sudahPaket = (p) => { const pk = paketUntuk(p); return pk.length > 0 && pk.every((j) => (p.sd || []).indexOf(j) > -1); };
  const ikonPeserta = (j) => ic(j === 'WISUDAWAN' ? 'school' : j === 'PANITIA' ? 'badge' : j === 'PENDAMPING' ? 'family_restroom' : 'person');
  const setJenis = () => {
    view.querySelectorAll('[data-j] button').forEach((b) => b.classList.toggle('on', b.dataset.v === jenis));
    $('[data-lbl]').textContent = 'MODE: ' + { HADIR: 'KEHADIRAN + SNACK', MAKAN: 'MAKAN SIANG', FOTO: 'FOTO WISUDAWAN & KELUARGA' }[jenis];
    $('[data-lj]').textContent = { HADIR: 'hadir + snack', MAKAN: 'makan', FOTO: 'foto' }[jenis];
    updStat(); if (cara === 'manual') renderManual();
  };
  const setCara = () => {
    view.querySelectorAll('[data-cara] button').forEach((b) => b.classList.toggle('on', b.dataset.c === cara));
    $('[data-qr]').style.display = cara === 'qr' ? '' : 'none'; $('[data-man]').style.display = cara === 'manual' ? '' : 'none';
    if (cara === 'manual') { if (scanner && aktif) { scanner.stop().catch(() => { }); aktif = false; $('[data-start]').style.display = ''; $('[data-start]').innerHTML = '<button class="btn primary lg">' + ic('photo_camera') + 'Aktifkan Kamera</button>'; $('[data-laser]').style.display = 'none'; } renderManual(); }
  };
  const bunyi = (ok) => { try { const c = new (window.AudioContext || window.webkitAudioContext)(), o = c.createOscillator(), g = c.createGain(); o.connect(g); g.connect(c.destination); o.frequency.value = ok ? 880 : 220; g.gain.value = .15; o.start(); o.stop(c.currentTime + (ok ? .12 : .35)); } catch (e) { } if (navigator.vibrate) navigator.vibrate(ok ? 60 : [80, 60, 80]); };
  function hasil(r) {
    const p = r.peserta || {}, cls = r.status === 'SAH' ? 'ok' : r.status === 'DUPLIKAT' ? 'dup' : 'nf';
    const ik = r.status === 'SAH' ? 'check' : r.status === 'DUPLIKAT' ? 'close' : r.status === 'OFFLINE' ? 'cloud_off' : 'priority_high';
    $('[data-res]').innerHTML = '<div class="scanres ' + cls + '"><div class="ph">' + ikonPeserta(p.jenis) + '</div><div style="min-width:0"><div class="row" style="gap:6px">' + (p.kategori ? pill(p.kategori, 'dark') : '') + (p.kursi ? pill('Kursi ' + p.kursi, 'mute') : '') + (r.metode === 'Centang manual' ? pill('Manual', 'lilac') : '') + '</div><div style="font-size:19px;font-weight:600;margin:4px 0 2px">' + esc(p.nama || r.kode || 'Tidak dikenal') + '</div><div class="small">' + esc(p.sub || '') + '</div><div class="small b" style="margin-top:6px">' + esc(r.pesan || '') + (r.status === 'SAH' && jenis === 'FOTO' && p.pendamping ? ' · bersama ' + p.pendamping + ' keluarga' : '') + '</div></div><div class="big">' + ic(ik) + '</div></div>';
    bunyi(r.status === 'SAH' || r.status === 'OFFLINE');
    if (cara === 'manual') toast((p.nama ? p.nama + ' — ' : '') + (r.pesan || ''), r.status === 'SAH' || r.status === 'OFFLINE' ? 'ok' : 'warn');   // hasil tetap terlihat saat menggulir daftar
    const li = document.createElement('div'); li.className = 'row sb'; li.innerHTML = '<span>' + esc(p.nama || r.kode || '-') + (r.metode === 'Centang manual' ? ' <span class="tiny muted">(manual)</span>' : '') + '</span>' + pill(r.status === 'SAH' ? 'Sah' : r.status === 'DUPLIKAT' ? 'Duplikat' : r.status === 'OFFLINE' ? 'Offline' : r.status === 'DITOLAK' ? 'Ditolak' : 'Tidak dikenal', r.status === 'SAH' ? 'ok' : r.status === 'DUPLIKAT' || r.status === 'DITOLAK' ? 'bad' : 'warn');
    const ll = $('[data-loglist]'); ll.prepend(li); while (ll.children.length > 8) ll.lastChild.remove();
  }
  function cekLokal(kode, manual) {
    const t = tokOf(kode), p = idx && idx.peserta.find((x) => x.t === t);
    if (!p) return { status: 'TIDAK_DITEMUKAN', pesan: 'QR tidak ada di data offline.', kode: t };
    const ps = { nama: p.n, kategori: p.k, sub: p.s, kursi: p.kr, jenis: p.j }, pk = paketUntuk(p);
    if (!pk.length) return { status: 'DITOLAK', pesan: 'QR pendamping tidak berlaku untuk layanan ini.' + (jenis === 'FOTO' ? ' Pakai QR wisudawan.' : ''), peserta: ps };   // v1.3
    if (sudahPaket(p)) return { status: 'DUPLIKAT', pesan: 'Sudah tercatat (data offline).', peserta: ps };
    p.sd = (p.sd || []).concat(pk.filter((j) => (p.sd || []).indexOf(j) === -1)); Store.set('scanidx:' + Sesi.kid, idx);
    return { status: 'OFFLINE', pesan: 'Tersimpan offline — akan disinkronkan otomatis.', peserta: ps, metode: manual ? 'Centang manual' : '' };
  }
  async function proses(kode, manual) {
    const now = Date.now(); if (kode === terakhir.kode && now - terakhir.t < 3500) return; terakhir = { kode, t: now };
    const item = { kode, jenis, clientId: uid(), waktu: new Date().toISOString(), perangkat: navigator.userAgent.slice(0, 50) };
    if (manual) item.manual = true;
    if (!navigator.onLine) { antre.push(item); Store.set(QK, antre); hasil(cekLokal(kode, manual)); updNet(); renderManual(); return; }
    // v1.3 — tampilkan nama peserta seketika dari indeks HP (status sah/duplikat menyusul dari server, ±1 dtk)
    const tS = tokOf(kode), ps = idx && idx.peserta.find((x) => x.t === tS);
    if (ps) $('[data-res]').innerHTML = '<div class="scanres"><div class="ph">' + ikonPeserta(ps.j) + '</div><div style="min-width:0"><div class="row" style="gap:6px">' + (ps.k ? pill(ps.k, 'dark') : '') + (ps.kr ? pill('Kursi ' + ps.kr, 'mute') : '') + '</div><div style="font-size:19px;font-weight:600;margin:4px 0 2px">' + esc(ps.n) + '</div><div class="small">' + esc(ps.s || '') + '</div><div class="small b" style="margin-top:6px">Mencatat ' + esc(NAMA_J[jenis] || '') + '…</div></div><div class="big">' + ic('hourglass_top') + '</div></div>';
    const r = await API.write('scan.do', item, { silent: true, retry: false, reqId: item.clientId });
    if (r.network) { antre.push(item); Store.set(QK, antre); hasil(cekLokal(kode, manual)); updNet(); renderManual(); return; }
    if (!r.success) { hasil((r.data) || { status: 'TIDAK_DITEMUKAN', pesan: r.message, kode }); return; }
    hasil(r.data);
    if (idx && (r.data.status === 'SAH' || r.data.status === 'DUPLIKAT')) { const p = idx.peserta.find((x) => x.t === tS); if (p) { const tambah = r.data.status === 'SAH' ? (r.data.tercatat || PAKET[jenis]) : paketUntuk(p); p.sd = (p.sd || []).concat(tambah.filter((j) => (p.sd || []).indexOf(j) === -1)); Store.set('scanidx:' + Sesi.kid, idx); } }
    updStat(true); renderManual();
  }
  async function sinkron() {
    if (!antre.length || !navigator.onLine) return;
    const kirim = antre.slice(0, 100);
    const r = await API.write('scan.sync', { items: kirim }, { silent: true, retry: false });
    if (r.success) { antre = antre.slice(kirim.length); Store.set(QK, antre); toast(r.data.sah + ' scan offline tersinkron.', 'ok'); updStat(true); }
    updNet();
  }
  function updNet() { $('[data-net]').innerHTML = navigator.onLine ? (antre.length ? '<span style="color:#854D0E">' + ic('cloud_sync') + ' ' + antre.length + ' antrean sinkron</span>' : '<span style="color:#166534">' + ic('cloud_done') + ' Tersambung</span>') : '<span style="color:#991B1B">' + ic('cloud_off') + ' Offline · ' + antre.length + ' antre</span>'; }
  async function updStat(paksa) {
    if (paksa || !stats) { const r = await API.read('scan.stats', { jenis }, { silent: true }); if (r.success) stats = r.data; }
    if (!stats) return; const tot = (stats.per[jenis] || {}).total || 0;
    $('[data-tot]').innerHTML = tot + ' <span class="muted" style="font-size:16px;font-weight:400">/ ' + (jenis === 'FOTO' ? (stats.totalKategori.WISUDAWAN || 0) : stats.peserta) + '</span>';
  }
  async function muatIndeks() { const r = await API.read('scan.index', {}, { silent: true }); if (r.success) { idx = r.data; Store.set('scanidx:' + Sesi.kid, idx); if (cara === 'manual') renderManual(); } }

  /* ---------------- v1.4 Centang Manual: daftar semua peserta, centang satu per satu setelah identitas dipastikan */
  const KAT = [['', 'Semua'], ['TAMU', 'Tamu'], ['WISUDAWAN', 'Wisudawan'], ['PENDAMPING', 'Pendamping'], ['PANITIA', 'Panitia']];
  function daftarManual() {
    const q = fCari.toLowerCase();
    return (idx ? idx.peserta : []).filter((p) => (!fKat || p.j === fKat) && (!jenis || jenis !== 'FOTO' || p.j === 'WISUDAWAN') && (!q || (p.n + ' ' + p.s + ' ' + p.k + ' ' + (p.kr || '') + ' ' + p.t).toLowerCase().indexOf(q) > -1) && (!fBelum || !sudahPaket(p)))
      .sort((a, b) => String(a.n).localeCompare(String(b.n), 'id'));
  }
  function renderManual() {
    const el = $('[data-man]'); if (!el || cara !== 'manual') return;
    if (!idx) { el.innerHTML = '<div class="card">' + UI.skeleton(5) + '</div>'; return; }
    const L = daftarManual(), hit = {}; (idx.peserta || []).forEach((p) => { hit[p.j] = (hit[p.j] || 0) + 1; });
    const ada = !!el.querySelector('[data-mcari]'), fokus = document.activeElement && document.activeElement.matches && document.activeElement.matches('[data-mcari]');
    const listHtml = L.slice(0, batas).map((p) => {
      const pk = paketUntuk(p), ok = sudahPaket(p);
      return '<div class="row" style="gap:10px;padding:10px 12px;border-top:1px solid #E5E1D8;align-items:center"><span class="iconbtn" style="background:#F4F1EA;flex-shrink:0">' + ikonPeserta(p.j) + '</span><div style="flex:1;min-width:0"><b style="display:block">' + esc(p.n) + '</b><div class="tiny muted">' + esc([p.k, p.s, p.kr ? 'Kursi ' + p.kr : ''].filter(Boolean).join(' · ')) + '</div><div class="row" style="gap:4px;margin-top:4px">' + pk.map((j) => pill(((p.sd || []).indexOf(j) > -1 ? '✓ ' : '') + { HADIR: 'Hadir', SNACK: 'Snack', MAKAN: 'Makan', FOTO: 'Foto' }[j], (p.sd || []).indexOf(j) > -1 ? 'ok' : 'mute')).join('') + (!pk.length ? pill('Tidak berlaku', 'warn') : '') + '</div></div>' +
        (ok ? '<span class="pill ok">' + ic('check') + 'Tercatat</span>' : pk.length ? '<button class="btn sm primary" data-centang="' + p.t + '">' + ic('check_box') + 'Centang</button>' : '') + '</div>';
    }).join('');
    if (!ada) {
      el.innerHTML = '<div class="card pad0"><div style="padding:12px 14px"><div class="notice info small mb">' + ic('verified_user') + '<div>Gunakan bila QR/kamera bermasalah. <b>Pastikan orangnya benar</b> (tanya nama, cocokkan jabatan/instansi atau nama wisudawan untuk pendamping) sebelum mencentang. Nama Anda tercatat sebagai petugas dengan metode <b>Centang manual</b> di Rekap Scan.</div></div>' +
        '<input class="inp" data-mcari placeholder="Cari nama, instansi, NIM, kursi…" value="' + esc(fCari) + '"><div class="row mt" style="gap:6px" data-mkat></div><label class="check small mt"><input type="checkbox" data-mbelum' + (fBelum ? ' checked' : '') + '> Sembunyikan yang sudah tercatat</label></div><div data-mlist></div><div data-mmore style="padding:10px 14px"></div></div>';
    }
    el.querySelector('[data-mkat]').innerHTML = KAT.map((k) => '<button class="chip' + (fKat === k[0] ? ' on' : '') + '" data-mk="' + k[0] + '" style="cursor:pointer' + (fKat === k[0] ? ';background:#1F1F1F;color:#fff' : '') + '">' + k[1] + (k[0] ? ' ' + (hit[k[0]] || 0) : '') + '</button>').join('');
    el.querySelector('[data-mlist]').innerHTML = listHtml || '<div class="small muted" style="padding:14px">' + (fBelum && !fCari ? 'Semua peserta di filter ini sudah tercatat ✔' : 'Tidak ditemukan.') + '</div>';
    el.querySelector('[data-mmore]').innerHTML = L.length > batas ? '<button class="btn sm block" data-mlagi>Tampilkan lebih banyak (' + (L.length - batas) + ' lagi)</button>' : '<span class="tiny muted">' + L.length + ' orang ditampilkan</span>';
    if (fokus) el.querySelector('[data-mcari]').focus();
  }
  function konfirmasiManual(t) {
    const p = idx.peserta.find((x) => x.t === t); if (!p) return;
    const pk = paketUntuk(p), body = document.createElement('div');
    body.innerHTML = '<div class="card cream" style="padding:14px"><div class="row" style="gap:6px">' + pill(p.k, 'dark') + (p.kr ? pill('Kursi ' + p.kr, 'mute') : '') + '</div><div style="font-size:20px;font-weight:700;margin:6px 0 2px">' + esc(p.n) + '</div><div class="small">' + esc(p.s || '') + '</div></div>' +
      '<p class="small" style="margin:12px 0 6px">Akan dicatat: <b>' + pk.map((j) => ({ HADIR: 'Kehadiran', SNACK: 'Snack', MAKAN: 'Makan', FOTO: 'Foto' }[j])).join(' + ') + '</b> oleh <b>' + esc(Sesi.me.nama || '') + '</b> (centang manual).</p>' +
      '<label class="check"><input type="checkbox" data-yakin> Saya sudah memastikan orang ini benar ' + esc(p.j === 'PENDAMPING' ? 'pendamping dari wisudawan tersebut' : p.j === 'TAMU' ? 'tamu undangan tersebut' : p.j === 'WISUDAWAN' ? 'wisudawan tersebut' : 'panitia tersebut') + '.</label>';
    modal({ title: 'Centang Manual · ' + { HADIR: 'Hadir + Snack', MAKAN: 'Makan', FOTO: 'Foto' }[jenis], body, buttons: [{ label: 'Batal' }, { label: 'Centang sekarang', cls: 'primary', onClick: () => { if (!body.querySelector('[data-yakin]').checked) { toast('Centang dulu pernyataan bahwa identitasnya sudah dipastikan.', 'warn'); return false; } terakhir = { kode: '', t: 0 }; proses(t, true); } }] });
  }
  $('[data-man]').addEventListener('input', debounce((e) => { if (e.target.matches('[data-mcari]')) { fCari = e.target.value.trim(); batas = 40; renderManual(); } }, 250));
  $('[data-man]').addEventListener('change', (e) => { if (e.target.matches('[data-mbelum]')) { fBelum = e.target.checked; batas = 40; renderManual(); } });
  $('[data-man]').addEventListener('click', (e) => {
    const k = e.target.closest('[data-mk]'); if (k) { fKat = k.dataset.mk; batas = 40; renderManual(); return; }
    if (e.target.closest('[data-mlagi]')) { batas += 60; renderManual(); return; }
    const c = e.target.closest('[data-centang]'); if (c) konfirmasiManual(c.dataset.centang);
  });

  async function mulai() {
    try {
      const H = await lib('scanner');
      $('[data-start]').innerHTML = '<span class="pill dark">Membuka kamera…</span>';
      scanner = new H('qr-reader', { verbose: false });
      await scanner.start({ facingMode: 'environment' }, { fps: 12, qrbox: (w, h) => { const s = Math.floor(Math.min(w, h) * 0.7); return { width: s, height: s }; }, aspectRatio: 1 }, (txt) => proses(txt), () => { });
      aktif = true; $('[data-start]').style.display = 'none'; $('[data-laser]').style.display = '';
    } catch (e) {
      $('[data-start]').innerHTML = '<div style="text-align:center;color:#fff;padding:20px"><p>' + esc(/Permission|NotAllowed/i.test(String(e)) ? 'Izin kamera ditolak. Izinkan kamera di pengaturan browser, atau pakai Centang Manual.' : 'Kamera tidak tersedia: ' + (e.message || e)) + '</p><button class="btn primary">' + ic('refresh') + 'Coba lagi</button></div>';
    }
  }
  $('[data-start]').addEventListener('click', (e) => { if (e.target.closest('button')) mulai(); });
  view.querySelector('[data-j]').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; jenis = b.dataset.v; Store.set('scan_jenis', jenis); setJenis(); });
  view.querySelector('[data-cara]').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; cara = b.dataset.c; Store.set('scan_cara', cara); setCara(); });
  const onl = () => { updNet(); sinkron(); }; window.addEventListener('online', onl); window.addEventListener('offline', updNet);
  App.onLeave = () => { window.removeEventListener('online', onl); window.removeEventListener('offline', updNet); if (scanner && aktif) scanner.stop().catch(() => { }); };
  setJenis(); setCara(); updNet();
  muatIndeks(); sinkron();
  App.every(20000, () => { sinkron(); if (SW.Activity.due('scanstat', 20000, 60000)) updStat(true); });
  App.every(300000, muatIndeks);
});
