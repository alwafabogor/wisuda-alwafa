/* Rekap Scan — v1.4: Kehadiran & Snack (digabung), Makanan, Foto — siapa sudah / belum, petugas & metode (Scan QR / Centang manual) + unduh PDF/Excel */
App.page('rekapscan', async function (view) {
  const { esc, API, SWR, Sesi, lib, eksporXLSX, tglID, angka, toast, konfirmasi } = SW, { ic, pill, table, hbars, PAL } = UI;
  if (App.perluKegiatan(view)) return;
  const J = [['HADIR', 'Kehadiran & Snack'], ['MAKAN', 'Pengambilan Makanan'], ['FOTO', 'Foto Wisudawan & Keluarga']];
  let jenis = 'HADIR', D = null, tbl = null;
  view.innerHTML = App.head('Rekap Scan QR', 'Laporan otomatis dari pemindaian QR & centang manual petugas di hari-H.', '<button class="btn" data-xls>' + ic('table_view') + 'Excel</button><button class="btn primary" data-pdf>' + ic('picture_as_pdf') + 'Generate PDF</button>') +
    '<div class="tabs" data-tabs>' + J.map((j) => '<button data-j="' + j[0] + '">' + j[1] + '</button>').join('') + '</div><div class="grid g-1-2"><div class="col"><div class="card yellow" data-sum></div><div class="card" data-kat></div><div class="card" data-ptg></div></div><div data-tbl></div></div>';
  const metodePill = (m) => m ? pill(m === 'Centang manual' ? 'Manual' : 'Scan QR', m === 'Centang manual' ? 'lilac' : 'sky') : '—';
  function pasangTabel(gabung) {
    const cols = [{ k: 'nama', label: 'Nama', render: (r) => '<b>' + esc(r.nama) + '</b><div class="small muted">' + esc(r.sub || '') + '</div>' }, { k: 'kategori', label: 'Kategori', render: (r) => pill(r.kategori, 'mute') },
      { k: 'status', label: gabung ? 'Hadir' : 'Status', render: (r) => pill(r.status, r.status === 'Sudah' ? 'ok' : 'warn') }];
    if (gabung) cols.push({ k: 'snack', label: 'Snack', render: (r) => pill(r.snack, r.snack === 'Sudah' ? 'ok' : 'warn') });
    cols.push({ k: 'waktu', label: 'Waktu', render: (r) => r.waktu ? esc(SW.jamID(r.waktu)) : '—' }, { k: 'petugas', label: 'Petugas' }, { k: 'metode', label: 'Metode', render: (r) => metodePill(r.metode) });
    tbl = table(view.querySelector('[data-tbl]'), { key: 'nama', cols, filters: [['', 'Semua'], ['Sudah', 'Sudah'], ['Belum', 'Belum'], ['Manual', 'Manual']], filterFn: (r, f) => f === 'Manual' ? r.metode === 'Centang manual' : r.status === f, pageSize: 40, searchKeys: ['nama', 'sub', 'kategori', 'petugas'] });
  }
  async function muat() {
    view.querySelectorAll('[data-j]').forEach((b) => b.classList.toggle('on', b.dataset.j === jenis));
    await SWR.load('scan.report', { jenis }, (d) => {
      if (!d) return; D = d;
      const gabung = !!d.gabung; if (!tbl || tbl._g !== gabung) { pasangTabel(gabung); tbl._g = gabung; }
      tbl.set(d.rows);
      const tot = d.rows.length, sudah = d.rows.filter((r) => r.status === 'Sudah').length, sn = gabung ? d.rows.filter((r) => r.snack === 'Sudah').length : 0;
      view.querySelector('[data-sum]').innerHTML = '<div class="small b" style="letter-spacing:.1em">' + esc(d.judul.toUpperCase()) + '</div><div style="font-size:40px;font-weight:700" class="num">' + sudah + '<span style="font-size:18px;font-weight:500"> / ' + tot + '</span></div><div class="bar"><i style="width:' + (tot ? sudah / tot * 100 : 0) + '%"></i></div><div class="small" style="margin-top:8px">' + (tot ? Math.round(sudah / tot * 1000) / 10 : 0) + '% · diperbarui ' + esc(SW.jamID(d.dibuat)) + '</div>' +
        (gabung ? '<div class="chipset mt"><span class="chip">' + ic('cookie') + ' Snack ' + sn + '</span></div>' : '') +
        (d.metode ? '<div class="chipset mt"><span class="chip">' + ic('qr_code_scanner') + ' Scan QR ' + (d.metode['Scan QR'] || 0) + '</span><span class="chip">' + ic('checklist') + ' Centang manual ' + (d.metode['Centang manual'] || 0) + '</span></div>' : '');
      hbars(view.querySelector('[data-kat]'), Object.keys(d.rekap).map((k, i) => ({ label: k, value: d.rekap[k].sudah, max: d.rekap[k].total, text: d.rekap[k].sudah + ' / ' + d.rekap[k].total, color: PAL[i % 5] })));
      const P = d.petugas || {}, nm = Object.keys(P).sort((a, b) => (P[b].qr + P[b].manual) - (P[a].qr + P[a].manual));
      view.querySelector('[data-ptg]').innerHTML = '<b>' + ic('badge') + ' Per petugas</b>' + (nm.length ? '<div class="col small" style="gap:6px;margin-top:8px">' + nm.map((n) => '<div class="row sb"><span>' + esc(n) + '</span><span class="muted">' + P[n].qr + ' QR · ' + P[n].manual + ' manual</span></div>').join('') + '</div>' : '<div class="small muted mt">Belum ada yang tercatat.</div>');
    }, { maxAge: 10000 });
  }
  view.querySelector('[data-tabs]').addEventListener('click', (e) => { const b = e.target.closest('[data-j]'); if (b) { jenis = b.dataset.j; muat(); } });
  view.querySelector('[data-xls]').onclick = () => D && eksporXLSX({ Rekap: Object.keys(D.rekap).map((k) => ({ Kategori: k, Total: D.rekap[k].total, Sudah: D.rekap[k].sudah, Belum: D.rekap[k].total - D.rekap[k].sudah })), Detail: D.rows.map((r) => Object.assign({ Nama: r.nama, Keterangan: r.sub, Kategori: r.kategori, [D.gabung ? 'Hadir' : 'Status']: r.status }, D.gabung ? { Snack: r.snack } : {}, { Waktu: r.waktu ? SW.tglID(r.waktu, true) : '', Petugas: r.petugas, Metode: r.metode, Jumlah: r.jumlah })) }, D.judul + ' ' + new Date().toISOString().slice(0, 10));
  view.querySelector('[data-pdf]').onclick = async () => {
    if (!D) return; const { jsPDF } = await lib('jspdf'); const doc = new jsPDF({ unit: 'mm', format: 'a4' });
    const keg = App.boot.kegiatan || {}; let y = 16;
    doc.setFont('helvetica', 'bold'); doc.setFontSize(14); doc.text(D.judul.toUpperCase(), 105, y, { align: 'center' }); y += 6;
    doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.text((keg.Nama || '') + ' · dibuat ' + tglID(D.dibuat, true), 105, y, { align: 'center' }); y += 9;
    doc.setFont('helvetica', 'bold'); doc.text('Rekap per kategori', 14, y); y += 5; doc.setFont('helvetica', 'normal');
    Object.keys(D.rekap).forEach((k) => { const x = D.rekap[k]; doc.text(k + ': ' + x.sudah + ' / ' + x.total + ' (' + (x.total ? Math.round(x.sudah / x.total * 100) : 0) + '%)', 18, y); y += 5; });
    if (D.metode) { doc.text('Metode: Scan QR ' + (D.metode['Scan QR'] || 0) + ' · Centang manual ' + (D.metode['Centang manual'] || 0), 18, y); y += 5; }
    y += 3; doc.setFontSize(9);
    const kol = D.gabung ? [13, 20, 80, 110, 124, 138, 152, 182] : [13, 20, 86, 118, 134, 152, 182], hdr = D.gabung ? ['No', 'Nama', 'Kategori', 'Hadir', 'Snack', 'Waktu', 'Petugas', 'Metode'] : ['No', 'Nama', 'Kategori', 'Status', 'Waktu', 'Petugas', 'Metode'];
    const head = () => { doc.setFillColor(238, 238, 238); doc.rect(11, y - 4, 188, 6, 'F'); doc.setFont('helvetica', 'bold'); hdr.forEach((h, i) => doc.text(h, kol[i], y)); doc.setFont('helvetica', 'normal'); y += 6; };
    head();
    D.rows.forEach((r, i) => {
      if (y > 285) { doc.addPage(); y = 16; head(); }
      const v = [String(i + 1), doc.splitTextToSize(r.nama, D.gabung ? 58 : 64)[0], String(r.kategori).slice(0, 16), r.status].concat(D.gabung ? [r.snack] : []).concat([r.waktu ? SW.jamID(r.waktu) : '-', String(r.petugas || '').slice(0, 16), r.metode === 'Centang manual' ? 'Manual' : r.metode ? 'QR' : '-']);
      v.forEach((t, k) => doc.text(t, kol[k], y)); y += 5.2;
    });
    doc.save(D.judul + '.pdf');
  };
  muat();
});
