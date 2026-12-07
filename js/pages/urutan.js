/* Urutan Maju — v1.4: 2 banjar yang tidak bercampur (KIRI Akhwat · KANAN Ikhwan).
   Urutkan per banjar menurut abjad (bawaan) / NIM / acak, atau seret manual di dalam banjarnya.
   Urutan panggil MC & slide diturunkan dari kedua banjar (bawaan: per prodi, ikhwan dulu lalu akhwat). */
App.page('urutan', async function (view) {
  const { esc, API, SWR, Sesi, lib, toast } = SW, { ic, pill, kosong, avatar } = UI;
  if (App.perluKegiatan(view)) return;
  const edit = App.boleh('urutan', Sesi.is('SUPERADMIN', 'KOORDINATOR')) && !App.arsip();
  let tab = 'mhs', D = null, ubah = false, S = null, srt = [];   // S = { kiri:[id], kanan:[id], panggil, dasar }
  view.innerHTML = App.head('Urutan Maju', 'Dua banjar: kiri khusus Akhwat, kanan khusus Ikhwan. Urutan panggil MC & slide PPT mengikuti kedua banjar.', '<button class="btn" data-print>' + ic('print') + 'Cetak</button>' + (edit ? '<button class="btn primary" data-save disabled>' + ic('save') + 'Simpan urutan</button>' : '')) +
    '<div class="tabs"><button data-t="mhs" class="on">' + ic('school') + 'Mahasiswa</button><button data-t="senat">' + ic('gavel') + 'Senat / Tokoh</button></div><div data-body>' + UI.skeleton(8) + '</div>';
  const body = view.querySelector('[data-body]'), btnSave = view.querySelector('[data-save]');
  const byId = () => { const m = {}; (D.kiri || []).concat(D.kanan || []).forEach((x) => m[x.id] = x); return m; };
  const rank = (pid) => (D.rankProdi && D.rankProdi[pid] != null ? D.rankProdi[pid] : 999);
  const perProdi = () => String(S.panggil).indexOf('prodi_') === 0;
  const tandai = () => { ubah = true; if (btnSave) btnSave.disabled = false; };

  /** Sama dengan gabungPanggil_ di server (Denah.gs). */
  function gabung(kiri, kanan, panggil) {
    if (panggil === 'ikhwan') return kanan.concat(kiri);
    if (panggil === 'akhwat') return kiri.concat(kanan);
    if (panggil === 'selang') { const o = []; for (let i = 0; i < Math.max(kiri.length, kanan.length); i++) { if (kanan[i]) o.push(kanan[i]); if (kiri[i]) o.push(kiri[i]); } return o; }
    const P = byId(), [a, b] = panggil === 'prodi_akhwat' ? [kiri, kanan] : [kanan, kiri], prodis = [];
    kiri.concat(kanan).forEach((id) => { const p = (P[id] || {}).prodiId; if (prodis.indexOf(p) === -1) prodis.push(p); });
    prodis.sort((x, y) => rank(x) - rank(y));
    const out = []; prodis.forEach((p) => { a.forEach((id) => { if ((P[id] || {}).prodiId === p) out.push(id); }); b.forEach((id) => { if ((P[id] || {}).prodiId === p) out.push(id); }); });
    return out;
  }
  function nimBanding(x, y) { x = String(x || '').trim(); y = String(y || '').trim(); if (!x || !y) return x ? -1 : y ? 1 : 0; if (/^\d+$/.test(x) && /^\d+$/.test(y) && x.length !== y.length) return x.length - y.length; return x < y ? -1 : x > y ? 1 : 0; }
  function susun(ids, cara) {
    const P = byId(), r = {}; ids.forEach((id) => r[id] = Math.random());
    return ids.slice().sort((a, b) => {
      const A = P[a], B = P[b];
      if (perProdi()) { const d = rank(A.prodiId) - rank(B.prodiId); if (d) return d; }
      if (cara === 'acak') return r[a] - r[b];
      if (cara === 'nim') { const c = nimBanding(A.nim, B.nim); if (c) return c; }
      return String(A.nama).localeCompare(String(B.nama), 'id') || nimBanding(A.nim, B.nim);
    });
  }

  function itemHtml(x, i, kode) {
    return '<div class="row" data-id="' + x.id + '" style="gap:10px;padding:9px 12px;border-top:1px solid #E5E1D8;background:#fff;flex-wrap:nowrap">' +
      (edit ? '<span class="drag" style="cursor:grab;color:#A3A199;touch-action:none">' + ic('drag_indicator') + '</span>' : '') +
      '<b class="num" style="min-width:34px" data-no>' + kode + (i + 1) + '</b>' + avatar(x.nama, '', 'sm') +
      '<div style="flex:1 1 120px;min-width:0"><b style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(x.nama) + (x.terbaik === 'YA' ? ' ⭐' : '') + '</b><div class="small muted" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc((x.nim || 'NIM —') + ' · ' + (x.singkat || x.prodi || '—')) + '</div></div>' +
      (x.tanpaJK ? pill('JK kosong', 'warn') : '') + (x.kursi ? pill(x.kursi, 'mute') : '') + '</div>';
  }
  function banjarHtml(sisi) {
    const P = byId(), ids = S[sisi], akh = sisi === 'kiri';
    return '<div class="card pad0" style="overflow:hidden"><div class="row sb" style="padding:12px 14px;background:' + (akh ? '#EFE8FD' : '#E9F5FD') + '"><div><div class="tiny b" style="letter-spacing:.12em">' + (akh ? '◀ BANJAR KIRI' : 'BANJAR KANAN ▶') + '</div><b style="font-size:17px">' + (akh ? 'Akhwat' : 'Ikhwan') + '</b></div>' + pill(ids.length + ' orang', akh ? 'lilac' : 'sky') + '</div>' +
      '<div data-sort="' + sisi + '" style="min-height:48px">' + (ids.length ? ids.map((id, i) => itemHtml(P[id], i, akh ? 'A' : 'I')).join('') : '<div class="small muted" style="padding:14px">Belum ada ' + (akh ? 'akhwat' : 'ikhwan') + '.</div>') + '</div></div>';
  }
  function panggilHtml() {
    const P = byId(), urut = gabung(S.kiri, S.kanan, S.panggil); let grp = null, h = '';
    urut.forEach((id, i) => {
      const x = P[id]; if (!x) return;
      if (perProdi() && x.prodiId !== grp) { grp = x.prodiId; h += '<div class="tiny b muted" style="padding:10px 14px 4px;letter-spacing:.1em">' + esc((x.prodi || 'Prodi belum diisi').toUpperCase()) + '</div>'; }
      h += '<div class="row" style="gap:10px;padding:6px 14px;border-top:1px solid #F0EDE6"><b class="num" style="width:30px">' + (i + 1) + '</b><span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(x.nama) + '</span>' + pill(x.banjar === 'P' ? 'Akhwat' : 'Ikhwan', x.banjar === 'P' ? 'lilac' : 'sky') + '</div>';
    });
    return h || '<div class="small muted" style="padding:14px">Belum ada wisudawan.</div>';
  }
  function render() {
    if (!D) return;
    srt.forEach((s) => { try { s.destroy(); } catch (e) { } }); srt = [];
    if (tab === 'senat') return renderSenat();
    const total = S.kiri.length + S.kanan.length;
    if (!total) { body.innerHTML = '<div class="card">' + kosong('Belum ada wisudawan', 'Tambahkan atau impor data wisudawan di Master Data.', 'school', '<a class="btn primary" href="#/master?tab=Wisudawan">Master Data</a>') + '</div>'; return; }
    const P = byId(), tanpaJK = Object.keys(P).filter((id) => P[id].tanpaJK).length;
    body.innerHTML = (edit ? '<div class="card row mb" style="padding:12px 14px;gap:10px;align-items:center">' +
      '<span class="small b">Urutkan tiap banjar:</span><div class="seg" data-cara data-nodd><button data-c="abjad" class="' + (S.dasar === 'abjad' ? 'on' : '') + '">' + ic('sort_by_alpha') + ' Abjad</button><button data-c="nim" class="' + (S.dasar === 'nim' ? 'on' : '') + '">' + ic('pin') + ' NIM</button><button data-c="acak">' + ic('shuffle') + ' Acak</button></div>' +
      '<span class="sp"></span><label class="row small" style="gap:8px"><span class="b">Urutan panggil MC & slide</span><select class="inp sm" data-panggil style="width:auto">' + Object.keys(D.panggilOpsi || {}).map((k) => '<option value="' + k + '"' + (k === S.panggil ? ' selected' : '') + '>' + esc(D.panggilOpsi[k]) + '</option>').join('') + '</select></label></div>' : '') +
      ((D.belum || tanpaJK) ? '<div class="notice warn mb small">' + ic('info') + '<div>' + (D.belum ? '<b>' + D.belum + ' wisudawan</b> belum punya nomor urut — periksa susunan lalu tekan <b>Simpan urutan</b>. ' : '') + (tanpaJK ? '<b>' + tanpaJK + ' wisudawan</b> belum diisi JK di Master Data (sementara masuk banjar Ikhwan).' : '') + '</div></div>' : '') +
      '<div class="grid g2" style="align-items:start">' + banjarHtml('kiri') + banjarHtml('kanan') + '</div>' +
      '<div class="grid g-2-1 mt" style="align-items:start"><div class="card pad0"><div class="row sb" style="padding:12px 14px"><b>' + ic('record_voice_over') + ' Urutan panggil MC & slide</b><span class="small muted">' + esc((D.panggilOpsi || {})[S.panggil] || '') + '</span></div><div data-panggilan style="max-height:420px;overflow:auto">' + panggilHtml() + '</div></div>' +
      '<div class="col"><div class="card yellow"><b>Ringkasan</b><div class="chipset mt">' + Object.entries(Object.keys(P).reduce((m, id) => { const k = P[id].singkat || P[id].prodi || '—'; m[k] = (m[k] || 0) + 1; return m; }, {})).map(([k, n]) => '<span class="chip">' + n + ' ' + esc(k) + '</span>').join('') + '<span class="chip">' + S.kiri.length + ' akhwat</span><span class="chip">' + S.kanan.length + ' ikhwan</span></div></div>' +
      '<div class="card cream small">' + ic('info') + ' ' + (edit ? 'Seret ' + ic('drag_indicator') + ' untuk menata ulang <b>di dalam banjarnya</b> — ikhwan dan akhwat tidak bisa tertukar. ' : '') + 'Nomor <b>A1, A2…</b> / <b>I1, I2…</b> adalah posisi barisan; MC memanggil sesuai daftar urutan panggil (<span class="kbd">{{daftar_wisudawan}}</span>) dan Studio Dokumen membuat slide dengan urutan yang sama.</div></div></div>';
    if (edit) pasang();
  }
  function renderSenat() {
    const s = D.senat;
    body.innerHTML = '<div class="card"><div class="row sb mb"><b>Barisan masuk Dewan Senat & Tokoh</b>' + (edit ? '<a class="btn sm" href="#/master?tab=SusunanSenat">' + ic('edit') + 'Kelola data</a>' : '') + '</div>' + (s.length ? '<div class="row" data-sort="senat" style="gap:12px;align-items:stretch">' + s.map((x, i) => '<div class="card lilac" data-id="' + x.SenatID + '" style="width:170px;padding:14px;cursor:' + (edit ? 'grab' : 'default') + '"><span class="pill dark" data-no>' + (i + 1) + '</span><div class="b" style="margin-top:10px">' + esc(x.Nama) + '</div><div class="small">' + esc(x.Jabatan || '') + '</div></div>').join('') + '</div>' : kosong('Belum ada susunan senat', 'Isi di Master Data → Senat & Tokoh.', 'gavel')) + '</div>';
    if (edit) pasang();
  }
  async function pasang() {
    const Sortable = await lib('sortable');
    body.querySelectorAll('[data-sort]').forEach((el) => {
      const sisi = el.dataset.sort;
      srt.push(Sortable.create(el, {
        group: 'banjar-' + sisi,   // grup berbeda per banjar → tidak bisa diseret ke banjar lain
        handle: sisi === 'senat' ? undefined : '.drag', animation: 150, ghostClass: 'sortable-ghost',
        onEnd: () => {
          tandai();
          const ids = [...el.children].map((c) => c.dataset.id).filter(Boolean);
          [...el.children].forEach((c, i) => { const n = c.querySelector('[data-no]'); if (n) n.textContent = (sisi === 'kiri' ? 'A' : sisi === 'kanan' ? 'I' : '') + (i + 1); });
          if (sisi === 'kiri' || sisi === 'kanan') { S[sisi] = ids; const pg = body.querySelector('[data-panggilan]'); if (pg) pg.innerHTML = panggilHtml(); }
        }
      }));
    });
  }
  body.addEventListener('click', (e) => {
    const c = e.target.closest('[data-c]'); if (!c || !edit) return;
    S.kiri = susun(S.kiri, c.dataset.c); S.kanan = susun(S.kanan, c.dataset.c);
    if (c.dataset.c !== 'acak') S.dasar = c.dataset.c;
    tandai(); render();
    toast(c.dataset.c === 'acak' ? 'Tiap banjar diacak' + (perProdi() ? ' (tetap dikelompokkan per prodi)' : '') + '. Tekan Simpan urutan.' : 'Tiap banjar diurutkan menurut ' + (c.dataset.c === 'nim' ? 'NIM' : 'abjad') + (perProdi() ? ' per prodi' : '') + '. Tekan Simpan urutan.', 'info');
  });
  body.addEventListener('change', (e) => { if (e.target.matches('[data-panggil]')) { S.panggil = e.target.value; tandai(); const pg = body.querySelector('[data-panggilan]'); if (pg) pg.innerHTML = panggilHtml(); render(); } });

  const muat = (fresh) => SWR.load('urutan.get', {}, (d) => {
    if (!d) return; D = d;
    if (!d.kiri) {   // server lama (≤ v1.3): susun banjar dari daftar tunggal
      const w = d.wisudawan || []; D.kiri = w.filter((x) => x.jk === 'P').map((x) => Object.assign({ banjar: 'P' }, x)); D.kanan = w.filter((x) => x.jk !== 'P').map((x) => Object.assign({ banjar: 'L' }, x));
      D.cfg = { dasar: 'abjad', panggil: 'prodi_ikhwan' }; D.panggilOpsi = { prodi_ikhwan: 'Per prodi — Ikhwan dulu, lalu Akhwat' }; D.rankProdi = {};
    }
    if (!ubah) S = { kiri: D.kiri.map((x) => x.id), kanan: D.kanan.map((x) => x.id), panggil: D.cfg.panggil, dasar: D.cfg.dasar };
    render();
  }, { maxAge: 10000, fresh });
  view.querySelectorAll('[data-t]').forEach((b) => b.onclick = () => { if (ubah && !confirm('Perubahan urutan belum disimpan. Lanjutkan?')) return; if (ubah) { ubah = false; S = { kiri: D.kiri.map((x) => x.id), kanan: D.kanan.map((x) => x.id), panggil: D.cfg.panggil, dasar: D.cfg.dasar }; } if (btnSave) btnSave.disabled = true; tab = b.dataset.t; view.querySelectorAll('[data-t]').forEach((x) => x.classList.toggle('on', x === b)); render(); });
  if (edit) {
    btnSave.onclick = async () => {
      let r;
      if (tab === 'mhs') r = await API.write('urutan.save', { kiri: S.kiri, kanan: S.kanan, panggil: S.panggil, dasar: S.dasar });
      else { const ids = [...body.querySelector('[data-sort]').children].map((c) => c.dataset.id); r = await API.write('data.bulkSave', { tabel: 'SusunanSenat', rows: ids.map((id, i) => ({ SenatID: id, No: i + 1 })) }); }
      if (r.success) { ubah = false; btnSave.disabled = true; muat(true); }
    };
  }
  view.querySelector('[data-print]').onclick = () => {
    const w = window.open('', '_blank'); if (!w || !D) return;
    const P = byId(), css = 'body{font-family:Arial;margin:22px}table{width:100%;border-collapse:collapse;font-size:12px}td,th{border:1px solid #333;padding:5px}th{background:#eee}h2,h3{text-align:center;margin:6px 0}.dua{display:flex;gap:14px;align-items:flex-start}.dua>div{flex:1}.pb{page-break-before:always}';
    let isi;
    if (tab === 'mhs') {
      const tb = (ids, k) => '<table><tr><th>No</th><th>Nama</th><th>NIM</th><th>Prodi</th></tr>' + ids.map((id, i) => '<tr><td>' + k + (i + 1) + '</td><td>' + esc(P[id].nama) + '</td><td>' + esc(P[id].nim || '') + '</td><td>' + esc(P[id].singkat || P[id].prodi) + '</td></tr>').join('') + '</table>';
      const pg = gabung(S.kiri, S.kanan, S.panggil);
      isi = '<h2>URUTAN MAJU WISUDAWAN</h2><p style="text-align:center;font-size:12px">Panggung di depan · banjar kiri khusus akhwat, banjar kanan khusus ikhwan</p><div class="dua"><div><h3>◀ BANJAR KIRI — AKHWAT (' + S.kiri.length + ')</h3>' + tb(S.kiri, 'A') + '</div><div><h3>BANJAR KANAN — IKHWAN (' + S.kanan.length + ') ▶</h3>' + tb(S.kanan, 'I') + '</div></div>' +
        '<div class="pb"><h2>URUTAN PANGGIL MC</h2><p style="text-align:center;font-size:12px">' + esc((D.panggilOpsi || {})[S.panggil] || '') + '</p><table><tr><th>No</th><th>Nama</th><th>NIM</th><th>Prodi</th><th>Banjar</th><th>Kursi</th></tr>' + pg.map((id, i) => '<tr><td>' + (i + 1) + '</td><td>' + esc(P[id].nama) + '</td><td>' + esc(P[id].nim || '') + '</td><td>' + esc(P[id].prodi) + '</td><td>' + (P[id].banjar === 'P' ? 'Kiri (A' : 'Kanan (I') + (S[P[id].banjar === 'P' ? 'kiri' : 'kanan'].indexOf(id) + 1) + ')</td><td>' + esc(P[id].kursi || '') + '</td></tr>').join('') + '</table></div>';
    } else isi = '<h2>SUSUNAN MASUK SENAT</h2><table><tr><th>No</th><th>Nama</th><th>Jabatan</th></tr>' + D.senat.map((x, i) => '<tr><td>' + (i + 1) + '</td><td>' + esc(x.Nama) + '</td><td>' + esc(x.Jabatan || '') + '</td></tr>').join('') + '</table>';
    w.document.write('<html><head><meta charset="utf-8"><title>Urutan Maju</title><style>' + css + '</style></head><body>' + isi + '<script>setTimeout(()=>print(),400)<\/script></body></html>'); w.document.close();
  };
  await muat();
});
