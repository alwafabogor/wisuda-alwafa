/* Souvenir Panitia — v1.4: setiap panitia mencentang sendiri penerimaan souvenir/hadiah SEKALI (permanen).
   Superadmin & Petugas Souvenir (penanda) dapat mencentang atas nama panitia lain + memantau rekap & unduh Excel/PDF. */
App.page('souvenir', async function (view) {
  const { esc, API, SWR, lib, eksporXLSX, tglID, jamID, konfirmasi } = SW, { ic, pill, table, hbars, PAL, kosong } = UI;
  if (App.perluKegiatan(view)) return;
  const arsip = App.arsip();
  let D = null, tbl = null;
  view.innerHTML = App.head('Souvenir Panitia', 'Tanda terima souvenir / hadiah panitia. Sekali dicentang tersimpan permanen dan tidak bisa dibatalkan.', '<span data-tools class="row" style="gap:8px"></span>') +
    '<div data-saya></div><div data-kelola></div>';
  const elSaya = view.querySelector('[data-saya]'), elKel = view.querySelector('[data-kelola]'), elTools = view.querySelector('[data-tools]');
  function waktuTeks(r) { return r.waktu ? tglID(r.waktu) + ' · ' + jamID(r.waktu) : ''; }
  function renderSaya() {
    const s = D.saya;
    if (!s) { elSaya.innerHTML = D.kelola ? '' : '<div class="card">' + kosong('Akun Anda belum terdaftar sebagai panitia', 'Hubungi Koordinator Umum / Superadmin agar email Anda dimasukkan ke data panitia kegiatan ini.', 'redeem') + '</div>'; return; }
    elSaya.innerHTML = s.sudah
      ? '<div class="card mint mb row" style="gap:14px;align-items:center"><span class="iconbtn" style="background:#fff">' + ic('verified') + '</span><div style="flex:1;min-width:0"><div class="small b" style="letter-spacing:.1em">SOUVENIR SAYA</div><b style="font-size:18px">Sudah diterima</b><div class="small">' + esc(waktuTeks(s)) + ' · ' + esc(s.cara === 'Centang sendiri' ? 'dicentang sendiri' : 'dicentang oleh ' + s.oleh) + '</div></div>' + '<span class="pill dark">' + ic('lock') + ' Permanen</span>' + '</div>'
      : '<div class="card yellow mb"><div class="row" style="gap:14px;align-items:center"><span class="iconbtn" style="background:#fff">' + ic('redeem') + '</span><div style="flex:1;min-width:0"><div class="small b" style="letter-spacing:.1em">SOUVENIR SAYA · ' + esc(s.nama) + '</div><b style="font-size:18px">Belum tercatat</b><div class="small">Centang hanya setelah souvenir/hadiah benar-benar Anda terima. Centang tidak bisa dibatalkan.</div></div></div>' +
        (arsip ? '' : '<button class="btn primary lg block mt" data-saya-cent>' + ic('check_box') + 'Saya sudah menerima souvenir</button>') + '</div>';
  }
  function renderKelola() {
    if (!D.kelola) { elKel.innerHTML = '<div class="card cream small">' + ic('info') + ' Rekap seluruh panitia hanya dapat dilihat Superadmin dan Petugas Souvenir. Sudah diterima: <b>' + D.rekap.sudah + '</b> dari ' + D.rekap.total + ' panitia.</div>'; elTools.innerHTML = ''; return; }
    elTools.innerHTML = '<button class="btn" data-xls>' + ic('table_view') + 'Excel</button><button class="btn primary" data-pdf>' + ic('picture_as_pdf') + 'PDF</button>';
    if (!elKel.querySelector('[data-tbl]')) {
      elKel.innerHTML = '<div class="grid g-1-2"><div class="col"><div class="card yellow" data-sum></div><div class="card" data-div></div></div><div data-tbl></div></div>';
      tbl = table(elKel.querySelector('[data-tbl]'), { key: 'id', cols: [
        { k: 'nama', label: 'Panitia', render: (r) => '<b>' + esc(r.nama) + '</b><div class="small muted">' + esc([r.divisi, r.jabatan].filter(Boolean).join(' · ')) + '</div>' },
        { k: 'jenis', label: 'Jenis', render: (r) => pill(r.jenis, r.jenis === 'Pegawai' ? 'sky' : 'lilac') },
        { k: 'sudah', label: 'Status', render: (r) => r.sudah ? pill('Sudah', 'ok') : pill('Belum', 'warn') },
        { k: 'waktu', label: 'Waktu', render: (r) => r.waktu ? esc(waktuTeks(r)) : '—' },
        { k: 'oleh', label: 'Dicentang oleh', render: (r) => r.sudah ? esc(r.oleh) + '<div class="tiny muted">' + esc(r.cara) + '</div>' : '—' }],
        actions: (r) => r.sudah ? '<span class="tiny muted">' + ic('lock') + '</span>' : (arsip ? '' : '<button class="btn xs primary" data-cent="' + r.id + '">' + ic('check') + 'Centang</button>'),
        filters: [['', 'Semua'], ['Belum', 'Belum'], ['Sudah', 'Sudah']], filterFn: (r, f) => (f === 'Sudah') === r.sudah, pageSize: 40, searchKeys: ['nama', 'divisi', 'jabatan', 'oleh'] });
    }
    tbl.set(D.rows);
    const R = D.rekap;
    elKel.querySelector('[data-sum]').innerHTML = '<div class="small b" style="letter-spacing:.1em">SOUVENIR DITERIMA</div><div style="font-size:40px;font-weight:700" class="num">' + R.sudah + '<span style="font-size:18px;font-weight:500"> / ' + R.total + '</span></div><div class="bar"><i style="width:' + (R.total ? R.sudah / R.total * 100 : 0) + '%"></i></div><div class="chipset mt"><span class="chip">' + ic('person') + ' Centang sendiri ' + (D.cara || {}).sendiri + '</span><span class="chip">' + ic('badge') + ' Oleh petugas ' + (D.cara || {}).petugas + '</span></div>';
    const P = D.perDivisi || {};
    hbars(elKel.querySelector('[data-div]'), Object.keys(P).map((k, i) => ({ label: k, value: P[k].sudah, max: P[k].total, text: P[k].sudah + ' / ' + P[k].total, color: PAL[i % 5] })));
  }
  async function centang(id, nama) {
    const sendiri = !id;
    const ok = await konfirmasi(sendiri ? 'Anda menyatakan <b>sudah menerima souvenir/hadiah</b> panitia. Centang ini <b>permanen</b> dan tidak bisa dibatalkan. Lanjutkan?' : 'Catat bahwa <b>' + esc(nama) + '</b> sudah menerima souvenir? Tercatat atas nama Anda dan <b>tidak bisa dibatalkan</b>.', { ya: 'Ya, sudah diterima' });
    if (!ok) return;
    const r = await API.write('souvenir.centang', id ? { PanitiaID: id } : {});
    if (r.success) muat(true);
  }
  view.addEventListener('click', (e) => {
    if (e.target.closest('[data-saya-cent]')) return centang('');
    const c = e.target.closest('[data-cent]'); if (c) { const r = (D.rows || []).find((x) => x.id === c.dataset.cent); return centang(c.dataset.cent, r ? r.nama : ''); }
    if (e.target.closest('[data-xls]') && D && D.rows) eksporXLSX({ Rekap: Object.keys(D.perDivisi || {}).map((k) => ({ Divisi: k, Total: D.perDivisi[k].total, Sudah: D.perDivisi[k].sudah, Belum: D.perDivisi[k].total - D.perDivisi[k].sudah })), Detail: D.rows.map((r) => ({ Nama: r.nama, Jenis: r.jenis, Divisi: r.divisi, Jabatan: r.jabatan, Status: r.sudah ? 'Sudah' : 'Belum', Waktu: r.waktu ? tglID(r.waktu, true) : '', 'Dicentang oleh': r.oleh, Cara: r.cara })) }, 'Rekap Souvenir Panitia ' + new Date().toISOString().slice(0, 10));
    if (e.target.closest('[data-pdf]') && D && D.rows) pdf();
  });
  async function pdf() {
    const { jsPDF } = await lib('jspdf'); const doc = new jsPDF({ unit: 'mm', format: 'a4' }), keg = App.boot.kegiatan || {}; let y = 16;
    doc.setFont('helvetica', 'bold'); doc.setFontSize(14); doc.text('REKAP PENERIMAAN SOUVENIR PANITIA', 105, y, { align: 'center' }); y += 6;
    doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.text((keg.Nama || '') + ' · dibuat ' + tglID(D.dibuat, true), 105, y, { align: 'center' }); y += 8;
    doc.text('Sudah menerima: ' + D.rekap.sudah + ' dari ' + D.rekap.total + ' panitia · centang sendiri ' + D.cara.sendiri + ' · oleh petugas ' + D.cara.petugas, 14, y); y += 7; doc.setFontSize(9);
    const kol = [13, 21, 80, 122, 140, 168], hdr = ['No', 'Nama', 'Divisi', 'Status', 'Waktu', 'Dicentang oleh'];
    const head = () => { doc.setFillColor(238, 238, 238); doc.rect(11, y - 4, 188, 6, 'F'); doc.setFont('helvetica', 'bold'); hdr.forEach((h, i) => doc.text(h, kol[i], y)); doc.setFont('helvetica', 'normal'); y += 6; };
    head();
    D.rows.forEach((r, i) => { if (y > 285) { doc.addPage(); y = 16; head(); } [String(i + 1), doc.splitTextToSize(r.nama, 56)[0], String(r.divisi || '-').slice(0, 22), r.sudah ? 'Sudah' : 'Belum', r.waktu ? tglID(r.waktu) + ' ' + jamID(r.waktu) : '-', String(r.oleh || '-').slice(0, 18)].forEach((t, k) => doc.text(t, kol[k], y)); y += 5.2; });
    doc.save('Rekap Souvenir Panitia.pdf');
  }
  const muat = (fresh) => SWR.load('souvenir.data', {}, (d, c, err) => { if (err) { elSaya.innerHTML = '<div class="card">' + kosong('Gagal memuat', esc(err.message), 'error') + '</div>'; return; } if (!d) return; D = d; renderSaya(); renderKelola(); }, { maxAge: 10000, fresh });
  await muat();
});
