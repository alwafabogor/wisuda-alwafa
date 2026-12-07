/* Undangan (v1.3)
   • Tamu  — PJ Tamu membuat pesan dari templat Superadmin, lalu menyalin / membuka WhatsApp-nya sendiri.
             Setiap tamu mendapat tautan undangan + QR pribadinya. Status otomatis "Terkirim".
   • Wisudawan & Pendamping — tautan QR wisudawan + 1–5 QR pendamping; kirim manual (WA sendiri) atau
             broadcast WhatsApp (Fonnte) & Email lewat antrean.
   • Kirim ke WA PJ — pengelola mem-blast ke nomor WA tiap PJ: 1 pesan siap-teruskan per tamu (+ pengantar urutan).
   • Templat & Pendamping (Superadmin) — templat pesan + panduan placeholder, jumlah & layanan QR pendamping. */
App.page('undangan', async function (view, params) {
  const { esc, API, SWR, Sesi, modal, konfirmasi, toast, angka, qrDataUrl, unduh, debounce } = SW;
  const { ic, pill, kosong } = UI;
  if (App.perluKegiatan(view)) return;
  const KAT = { VVIP: 'Tamu VVIP', VIP: 'Tamu VIP', DOSEN: 'Dosen', UMUM: 'Tamu Umum' }, KATW = { VVIP: 'lilac', VIP: 'yellow', DOSEN: 'sky', UMUM: 'mute' };
  const LAYANAN = [['HADIR', 'Kehadiran + Snack'], ['MAKAN', 'Makan'], ['FOTO', 'Foto']];   // v1.4: hadir & snack satu paket
  const SUDAH = ['Terkirim', 'Konfirmasi', 'Hadir'];
  let D = null, tab = params.tab || 'tamu', fStatus = '', fPJ = null, q = '', halT = 1, pilihT = new Set(), qW = '', pilihW = new Set(), halW = 1, tokenDiminta = false, draf = null;

  /* ------------------------------------------------------------ util */
  const base = () => ((D && D.appUrl) || (App.boot.settings || {}).APP_URL || location.href.split('#')[0].replace(/index\.html$/, '')).replace(/[?#].*$/, '').replace(/\/+$/, '').replace(/\/index\.html$/, '');
  const link = (tok) => base() + '/tamu.html?k=' + encodeURIComponent(Sesi.kid) + '&t=' + tok;
  const isi = (tpl, v) => String(tpl || '').replace(/\{(\w+)\}/g, (m, k) => (v[k] == null ? '' : String(v[k]))).replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  const hp62 = (v) => { const s = String(v || '').replace(/\D/g, ''); return !s ? '' : s[0] === '0' ? '62' + s.slice(1) : s[0] === '8' ? '62' + s : s; };
  const hpOk = (v) => /^08\d{8,12}$/.test(String(v || ''));
  const waUrl = (hp, teks) => 'https://wa.me/' + hp62(hp) + '?text=' + encodeURIComponent(teks);
  async function salin(teks) {
    try { await navigator.clipboard.writeText(teks); return true; } catch (e) { }
    const ta = document.createElement('textarea'); ta.value = teks; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;top:-1000px;opacity:0'; document.body.appendChild(ta); ta.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch (e) { } ta.remove();
    if (!ok) modal({ title: 'Salin manual', body: '<p class="small muted">Tekan lama lalu pilih Salin.</p><textarea class="inp" rows="10" readonly>' + esc(teks) + '</textarea>' });
    return ok;
  }
  const varsTamu = (t) => Object.assign({}, D.vars, { nama: t.Nama, nama_arab: t.NamaArab || '', jabatan: t.Jabatan || '', instansi: t.Instansi || '', jabatan_instansi: [t.Jabatan, t.Instansi].filter(Boolean).join(' · '),
    kategori: KAT[t.Kategori] || t.Kategori, kursi: t.Kursi || 'menyusul', link: link(t.Token), kode: t.Token, pj: D.saya.nama, pj_wa: D.saya.wa || '' });
  const tplTamu = (t, T) => ((T || D.templat.tamu)[t.Kategori] || '').trim() || (T || D.templat.tamu).BAWAAN;
  const pesanTamu = (t) => isi(tplTamu(t), varsTamu(t));
  function varsWis(w) {
    const v = Object.assign({}, D.vars, { nama: w.Nama, nama_arab: w.NamaArab || '', nim: w.NIM || '', prodi: w.prodi || '', kursi: w.Kursi || 'menyusul', link: link(w.Token), kode: w.Token, jumlah_pendamping: w.pendamping.length, layanan_pendamping: D.pendamping.layananTeks }), baris = [];
    for (let i = 1; i <= 5; i++) { const t = w.pendamping[i - 1] || ''; v['link_pendamping_' + i] = t ? link(t) : ''; v['kode_pendamping_' + i] = t; if (t) baris.push('Pendamping ' + i + ': ' + link(t)); }
    v.link_pendamping = baris.length ? baris.join('\n') : '(tidak ada QR pendamping)';
    return v;
  }
  const varsPdp = (w, i) => Object.assign({}, D.vars, { nama_wisudawan: w.Nama, ke: i, jumlah_pendamping: w.pendamping.length, link: link(w.pendamping[i - 1]), kode: w.pendamping[i - 1], kursi: 'menyusul', layanan: D.pendamping.layananTeks });
  const placeholderTakDikenal = (tpl, jenis) => {
    const sah = new Set([].concat(D.placeholder[jenis] || [], D.placeholder.kegiatan || []).map((p) => p[0]).concat(Object.keys(D.vars || {})));
    if (jenis === 'wisudawan') for (let i = 1; i <= 5; i++) { sah.add('link_pendamping_' + i); sah.add('kode_pendamping_' + i); }
    if (jenis === 'tamu') sah.add('nama_arab');
    return [...new Set((String(tpl).match(/\{(\w+)\}/g) || []).map((x) => x.slice(1, -1)).filter((k) => !sah.has(k)))];
  };

  /* ------------------------------------------------------------ kerangka */
  view.innerHTML = App.head('Undangan', 'Pesan undangan tamu oleh PJ Tamu, undangan wisudawan beserta QR pendamping, dan templat pesan.', '<button class="btn" data-segar>' + ic('refresh') + 'Segarkan</button>') +
    '<div class="tabs" data-tabs></div><div data-isi>' + UI.skeleton(6) + '</div>';
  const isiEl = view.querySelector('[data-isi]');
  function renderTabs() {
    const T = [['tamu', 'Pesan Tamu', 'mail', D.tamu.length]].concat(D.saya.semua ? [['wisudawan', 'Wisudawan & Pendamping', 'family_restroom', D.wisudawan.length]] : []).concat(D.saya.sa ? [['templat', 'Templat & Pendamping', 'edit_note']] : [['panduan', 'Panduan', 'help']]);
    if (!T.some((t) => t[0] === tab)) tab = 'tamu';
    view.querySelector('[data-tabs]').innerHTML = T.map((t) => '<button data-t="' + t[0] + '" class="' + (t[0] === tab ? 'on' : '') + '">' + ic(t[2]) + t[1] + (t[3] != null ? ' <span class="n">' + t[3] + '</span>' : '') + '</button>').join('');
  }
  function render() {
    if (!D) return;
    renderTabs();
    if (tab === 'tamu') return renderTamu();
    if (tab === 'wisudawan') return renderWis();
    if (tab === 'templat') return renderTemplat();
    return renderPanduan(isiEl, true);
  }

  /* ------------------------------------------------------------ v1.3.1: alasan gagal WhatsApp + kirim ulang */
  function solusiWA(a) {
    a = String(a || '');
    if (/disconnect|device|connect|perangkat|terputus/i.test(a)) return 'Solusi: buka <b>fonnte.com → Device</b>, pastikan status <b>Connected</b> (bila terputus: <b>Connect</b> lalu scan QR dengan HP pengirim). HP pengirim harus menyala & tersambung internet. Setelah itu tekan <b>Kirim ulang</b>.';
    if (/quota|kuota/i.test(a)) return 'Solusi: kuota pesan Fonnte habis / kurang. Isi ulang atau naikkan paket di <b>fonnte.com</b>, lalu tekan <b>Kirim ulang</b>.';
    if (/token|unauthori|belong/i.test(a)) return 'Solusi: token Fonnte salah atau milik perangkat lain. Superadmin: <b>Pengaturan → Notifikasi</b> → tempel token dari <b>fonnte.com → Device → Token</b>, simpan, lalu <b>Kirim ulang</b>.';
    if (/package|paket|expired|kedaluwarsa/i.test(a)) return 'Solusi: paket Fonnte kedaluwarsa / tidak mendukung. Perpanjang paket di <b>fonnte.com</b>, lalu <b>Kirim ulang</b>.';
    if (/target|invalid number|nomor/i.test(a)) return 'Solusi: nomor WhatsApp tujuan tidak valid. Periksa No. WA di Master Data, lalu <b>Kirim ulang</b>.';
    return 'Solusi: periksa <b>fonnte.com → Device</b> (Connected, kuota cukup) dan menu <b>WhatsApp &amp; CRM → Antrean</b> untuk rinciannya, lalu tekan <b>Kirim ulang</b>.';
  }
  function bannerGagal(jenis) {
    const G = D.gagal; if (!G || !G[jenis]) return '';
    const al = Object.keys(G.alasan || {}).sort((a, b) => G.alasan[b] - G.alasan[a]), utama = (D.gangguanWA && D.gangguanWA.alasan) || al[0] || '';
    return '<div class="notice bad mb" style="align-items:flex-start">' + ic('error') + '<div style="flex:1"><b>' + G[jenis] + ' pesan ' + (jenis === 'pj' ? 'ke WhatsApp PJ' : 'undangan wisudawan') + ' gagal terkirim.</b> Alasan dari Fonnte: <i>' + esc(utama || 'tanpa keterangan') + '</i>' +
      (al.length > 1 ? ' <span class="tiny">(+' + (al.length - 1) + ' alasan lain)</span>' : '') + '<div class="small mt">' + solusiWA(utama) + '</div>' +
      '<div class="row mt" style="gap:8px"><button class="btn sm dark" type="button" data-ulang="' + jenis + '">' + ic('replay') + 'Kirim ulang ' + G[jenis] + ' pesan</button>' + (D.saya.sa ? '<button class="btn sm" type="button" data-cekwa>' + ic('smartphone') + 'Cek perangkat WhatsApp</button><span data-cekwainfo class="small"></span>' : '') + '</div></div></div>';
  }
  async function cekWA(btn) {
    const box = btn.parentNode.querySelector('[data-cekwainfo]'); btn.disabled = true;
    const d = await API.read('wa.device', {}, { fresh: true }); btn.disabled = false;
    if (!box) return;
    if (!d.success) { box.innerHTML = '<span class="pill bad">' + esc(d.message) + '</span>'; return; }
    const st = String(d.data.device_status || d.data.status || '-'), ok = /^connect/i.test(st) && !/disconnect/i.test(st);
    box.innerHTML = pill(ok ? 'Perangkat terhubung' : 'Perangkat: ' + st, ok ? 'ok' : 'bad') + ' ' + esc([d.data.device, d.data.package, d.data.quota != null ? 'kuota ' + d.data.quota : '', d.data.expired ? 'aktif s.d. ' + d.data.expired : ''].filter(Boolean).join(' · '));
  }

  /* ============================================================ TAB TAMU */
  function tamuTersaring() {
    const pjAktif = fPJ == null ? (D.saya.kelola && !D.tamu.some((t) => t.milik) ? '' : D.tamu.some((t) => t.milik) ? '__saya' : '') : fPJ;
    return D.tamu.filter((t) => (!fStatus || (fStatus === 'Belum' ? !SUDAH.includes(t.StatusUndangan) && t.StatusUndangan !== 'Tidak Hadir' : t.StatusUndangan === fStatus)) &&
      (!pjAktif || (pjAktif === '__saya' ? t.milik : pjAktif === '__kosong' ? !t.PJUndang : String(t.PJUndang).toLowerCase().indexOf(pjAktif.toLowerCase()) > -1)) &&
      (!q || [t.Nama, t.Jabatan, t.Instansi, t.PJUndang, t.NoWA].join(' ').toLowerCase().indexOf(q) > -1))
      .sort((a, b) => (SUDAH.includes(a.StatusUndangan) - SUDAH.includes(b.StatusUndangan)) || ['VVIP', 'VIP', 'DOSEN', 'UMUM'].indexOf(a.Kategori) - ['VVIP', 'VIP', 'DOSEN', 'UMUM'].indexOf(b.Kategori) || (Number(a.Urutan) || 999) - (Number(b.Urutan) || 999) || String(a.Nama).localeCompare(String(b.Nama)));
  }
  function renderTamu() {
    const T = D.tamu, n = (f) => T.filter(f).length, kel = D.saya.kelola;
    const belum = n((t) => !SUDAH.includes(t.StatusUndangan) && t.StatusUndangan !== 'Tidak Hadir');
    const pjOpt = D.saya.semua ? [['', 'Semua PJ'], ['__saya', 'Tamu saya'], ['__kosong', 'Belum ada PJ']].concat(D.pj.map((p) => [p.nama, p.nama + ' (' + p.terkirim + '/' + p.tamu + ')'])) : [];
    const pjAktif = fPJ == null ? (T.some((t) => t.milik) ? '__saya' : '') : fPJ;
    isiEl.innerHTML =
      (!D.saya.semua ? '<div class="card yellow mb"><div class="row sb"><div><b>' + ic('waving_hand') + ' Halo, ' + esc(D.saya.nama) + '</b><div class="small">Anda PJ untuk <b>' + T.length + ' tamu</b>. Tekan <b>Kirim WA</b> — pesan & tautan QR tamu terisi otomatis, tinggal kirim dari WhatsApp Anda. Bila panitia sudah mengirim pesan ke WhatsApp Anda, cukup <b>teruskan</b> lalu centang ' + ic('check') + '.</div></div>' +
        '<div style="min-width:160px"><div class="small b">' + (T.length - belum) + ' / ' + T.length + ' terkirim</div><div style="height:8px;background:#fff;border-radius:99px;border:1px solid var(--ink);overflow:hidden;margin-top:4px"><i style="display:block;height:100%;width:' + (T.length ? Math.round((T.length - belum) / T.length * 100) : 0) + '%;background:var(--ink)"></i></div></div></div></div>' : '') +
      (T.length && T.some((t) => !t.Token) ? '<div class="notice info mb">' + ic('qr_code_2') + '<div>Menyiapkan QR untuk tamu yang belum punya…</div></div>' : '') +
      bannerGagal('pj') +
      (!base().startsWith('https://') && !/127\.0\.0\.1|localhost/.test(base()) ? '<div class="notice mb">' + ic('link') + '<div>Alamat aplikasi belum HTTPS. Superadmin: isi <b>APP_URL</b> di Pengaturan → Umum agar tautan undangan benar.</div></div>' : '') +
      '<div class="grid g4 mb g-hp2">' + [['Total tamu', T.length, 'groups', ''], ['Belum dikirim', belum, 'schedule_send', 'Belum'], ['Terkirim', n((t) => t.StatusUndangan === 'Terkirim'), 'check', 'Terkirim'], ['Konfirmasi hadir', n((t) => t.StatusUndangan === 'Konfirmasi' || t.StatusUndangan === 'Hadir'), 'event_available', 'Konfirmasi']]
        .map((x) => '<button class="card flat" data-fs="' + x[3] + '" style="text-align:left;cursor:pointer;padding:12px 14px;' + (fStatus === x[3] ? 'border-color:var(--ink);box-shadow:inset 0 0 0 1px var(--ink)' : '') + '"><div class="small muted">' + ic(x[2]) + ' ' + x[0] + '</div><div style="font-size:24px;font-weight:700" class="num">' + angka(x[1]) + '</div></button>').join('') + '</div>' +
      '<div class="card pad0"><div class="row" style="padding:12px 14px;gap:10px"><div class="search" style="width:min(320px,100%)"><input class="inp" data-q placeholder="Cari nama / jabatan / instansi…" value="' + esc(q) + '"><button type="button" tabindex="-1">' + ic('search') + '</button></div>' +
      (D.saya.semua ? '<select class="inp sm" data-fpj style="max-width:240px" aria-label="Saring PJ">' + pjOpt.map((o) => '<option value="' + esc(o[0]) + '"' + (o[0] === pjAktif ? ' selected' : '') + '>' + esc(o[1]) + '</option>').join('') + '</select>' : '') +
      '<span class="sp"></span>' + (kel ? '<button class="btn sm wa" data-kepj>' + ic('forward_to_inbox') + 'Kirim ke WA PJ…</button>' : '') + (kel ? '<button class="btn sm" data-setpj' + (pilihT.size ? '' : ' disabled') + '>' + ic('person_add') + 'Tetapkan PJ' + (pilihT.size ? ' (' + pilihT.size + ')' : '') + '</button>' : '') +
      '<button class="btn sm" data-expt>' + ic('download') + 'Ekspor</button></div><div data-list style="padding:0 14px 14px"></div></div>';
    listTamu();
  }
  function listTamu() {
    const el = isiEl.querySelector('[data-list]'); if (!el) return;
    const rows = tamuTersaring(), per = 40, hal = Math.max(1, Math.ceil(rows.length / per)); halT = Math.min(halT, hal);
    const vis = rows.slice((halT - 1) * per, halT * per), kel = D.saya.kelola;
    el.innerHTML = !rows.length ? kosong(D.tamu.length ? 'Tidak ada tamu yang cocok' : 'Belum ada tamu untuk Anda', D.tamu.length ? 'Ubah pencarian atau saringan.' : (kel ? 'Tambahkan tamu di Master Data → Tamu.' : 'Minta Koordinator/Superadmin mengisi kolom <b>PJ Undang</b> tamu dengan nama Anda: <b>' + esc(D.saya.nama) + '</b>.'), 'mail') :
      (kel ? '<label class="check small" style="margin:4px 0 8px"><input type="checkbox" data-semuat' + (vis.length && vis.every((t) => pilihT.has(t.TamuID)) ? ' checked' : '') + '> Pilih semua di halaman ini</label>' : '') +
      '<div class="ulist">' + vis.map((t) => '<div class="uitem' + (SUDAH.includes(t.StatusUndangan) ? ' done' : '') + '" data-id="' + esc(t.TamuID) + '">' +
        (kel ? '<input type="checkbox" data-pt="' + esc(t.TamuID) + '"' + (pilihT.has(t.TamuID) ? ' checked' : '') + ' aria-label="Pilih ' + esc(t.Nama) + '">' : '<span class="av sm">' + esc(SW.inisial(t.Nama)) + '</span>') +
        '<div style="min-width:0"><div class="nm">' + esc(t.Nama) + '</div><div class="sub">' + esc([t.Jabatan, t.Instansi].filter(Boolean).join(' · ') || '—') + '</div>' +
        '<div class="row" style="gap:4px;margin-top:4px">' + pill(KAT[t.Kategori] || t.Kategori, KATW[t.Kategori]) + pill(t.StatusUndangan || 'Belum') + (t.NoWA ? '<span class="tiny muted">' + ic('call') + esc(t.NoWA) + '</span>' : '<span class="tiny" style="color:var(--warn)">tanpa no. WA</span>') + (kel && t.PJUndang ? '<span class="tiny muted">· PJ ' + esc(t.PJUndang) + '</span>' : '') + (t.kePJ ? '<span title="' + esc(t.kePJAlasan || '') + '">' + pill(t.kePJ === 'Terkirim' ? 'sudah di WA PJ' : t.kePJ === 'Gagal' ? 'gagal ke WA PJ' : 'antre ke WA PJ', t.kePJ === 'Terkirim' ? 'info' : t.kePJ === 'Gagal' ? 'bad' : 'warn') + '</span>' + (t.kePJ === 'Gagal' && t.kePJAlasan ? '<span class="tiny" style="color:var(--bad)">' + esc(t.kePJAlasan) + '</span>' : '') : '') + '</div></div>' +
        '<div class="uak">' + (!SUDAH.includes(t.StatusUndangan) ? '<button class="btn sm icon" data-a="tandai" title="Tandai sudah diteruskan / terkirim" aria-label="Tandai terkirim">' + ic('check') + '</button>' : '') + '<button class="btn sm" data-a="pesan" title="Lihat & ubah pesan">' + ic('edit_note') + '<span class="desk-only">Pesan</span></button><button class="btn sm wa" data-a="wa" title="Kirim lewat WhatsApp Anda"' + (t.Token ? '' : ' disabled') + '>' + ic('send') + 'Kirim WA</button></div></div>').join('') + '</div>' +
      (hal > 1 ? '<div class="pager" style="border:0;padding:10px 0 0"><span>' + angka(rows.length) + ' tamu</span><span class="row" style="gap:4px"><button class="btn xs" data-ph="-1"' + (halT < 2 ? ' disabled' : '') + '>‹</button><span>' + halT + ' / ' + hal + '</span><button class="btn xs" data-ph="1"' + (halT >= hal ? ' disabled' : '') + '>›</button></span></div>' : '<div class="tiny muted" style="padding-top:8px">' + angka(rows.length) + ' tamu</div>');
  }
  function tandai(ids, status) {
    const ub = []; D.tamu.forEach((t) => { if (ids.includes(t.TamuID) && (status === 'Belum' ? t.StatusUndangan === 'Terkirim' : !SUDAH.includes(t.StatusUndangan) && t.StatusUndangan !== 'Tidak Hadir')) { t.StatusUndangan = status; ub.push(t.TamuID); } });
    if (!ub.length) return;
    SWR.put('undangan.data', {}, D);
    API.write('undangan.tandai', { ids: ub, status }, { silent: true }).then((r) => { if (!r.success) { toast(r.message, 'err'); muat(true); } });
  }
  /** Kirim langsung: buka WhatsApp (sinkron dalam klik agar tidak diblokir), lalu tandai terkirim. */
  function kirimWA(t, teks) {
    if (!t.Token) return toast('QR tamu belum siap.', 'warn');
    window.open(waUrl(t.NoWA, teks || pesanTamu(t)), '_blank', 'noopener');
    tandai([t.TamuID], 'Terkirim'); if (tab === 'tamu') renderTamu();
  }
  async function composer(t) {
    let cur = t;
    const b = document.createElement('div');
    const m = modal({ title: 'Pesan undangan', size: 'wide', body: b, foot: false });
    async function tampil() {
      const t = cur, teks = pesanTamu(t), daftar = tamuTersaring(), idx = Math.max(0, daftar.findIndex((x) => x.TamuID === t.TamuID));
      const berikut = daftar.slice(idx + 1).concat(daftar.slice(0, Math.max(0, idx))).find((x) => x.TamuID !== t.TamuID && !SUDAH.includes(x.StatusUndangan)) || null;
      b.innerHTML = '<div class="row sb mb" style="align-items:flex-start"><div style="min-width:0"><b style="font-size:16px">' + esc(t.Nama) + '</b><div class="small muted">' + esc([KAT[t.Kategori], t.Jabatan, t.Instansi].filter(Boolean).join(' · ')) + '</div><div class="row" style="gap:6px;margin-top:6px">' + pill(t.StatusUndangan || 'Belum') + (t.NoWA ? pill(t.NoWA, 'mute') : '<span class="pill warn">tanpa no. WA — pilih kontak di WhatsApp</span>') + '</div></div>' +
        '<div class="qrbox" style="padding:6px"><img data-qr alt="QR ' + esc(t.Nama) + '" style="width:92px;height:92px"></div></div>' +
        '<label class="field full"><span>Pesan (boleh diubah sebelum dikirim — tidak mengubah templat)</span><textarea class="inp" rows="12" data-teks style="font-size:13.5px;line-height:1.5">' + esc(teks) + '</textarea></label>' +
        '<div class="row mt" style="gap:8px"><button class="btn wa" data-k="wa">' + ic('send') + 'Kirim lewat WhatsApp saya</button><button class="btn" data-k="salin">' + ic('content_copy') + 'Salin pesan</button><button class="btn sm" data-k="link">' + ic('link') + 'Salin tautan</button><button class="btn sm" data-k="qr">' + ic('download') + 'Unduh QR</button>' +
        (t.StatusUndangan === 'Terkirim' ? '<button class="btn sm ghost" data-k="batal">' + ic('undo') + 'Tandai belum</button>' : '') + '</div>' +
        '<div class="row sb mt" style="border-top:1px solid var(--line);padding-top:12px"><span class="tiny muted">' + ic('info') + ' Mengirim / menyalin otomatis menandai undangan <b>Terkirim</b>.</span>' + (berikut ? '<button class="btn sm dark" data-k="next" data-id="' + esc(berikut.TamuID) + '">Tamu berikutnya: ' + esc(berikut.Nama.split(' ').slice(0, 3).join(' ')) + ' ›</button>' : '<button class="btn sm" data-k="tutup">Selesai</button>') + '</div>';
      b.querySelector('[data-qr]').src = await qrDataUrl(t.Token, 240);
    }
    b.addEventListener('click', async (e) => {
      const x = e.target.closest('[data-k]'); if (!x) return;
      const t = cur, teks = b.querySelector('[data-teks]').value;
      if (x.dataset.k === 'wa') { kirimWA(t, teks); tampil(); }
      if (x.dataset.k === 'salin') { if (await salin(teks)) { toast('Pesan disalin — tempel di WhatsApp.', 'ok'); tandai([t.TamuID], 'Terkirim'); renderTamu(); tampil(); } }
      if (x.dataset.k === 'link' && await salin(link(t.Token))) toast('Tautan undangan disalin.', 'ok');
      if (x.dataset.k === 'qr') unduh(await qrDataUrl(t.Token, 720), 'QR ' + t.Nama + '.png');
      if (x.dataset.k === 'batal') { tandai([t.TamuID], 'Belum'); renderTamu(); tampil(); }
      if (x.dataset.k === 'next') { cur = D.tamu.find((y) => y.TamuID === x.dataset.id) || cur; tampil(); }
      if (x.dataset.k === 'tutup') m.close();
    });
    tampil();
  }
  function setPJ() {
    const ids = [...pilihT]; if (!ids.length) return;
    const b = document.createElement('div');
    b.innerHTML = '<p class="small muted">' + ids.length + ' tamu dipilih. PJ melihat tamu ini di menu Undangan miliknya.</p><label class="field"><span>Nama PJ Tamu</span><input class="inp" data-pj list="dl-pj" placeholder="Pilih atau ketik nama panitia"><datalist id="dl-pj">' + D.pj.map((p) => '<option value="' + esc(p.nama) + '">').join('') + '</datalist><small>Kosongkan untuk menghapus PJ. Beri penanda <b>PJ Tamu</b> pada panitia di Master Data → Panitia.</small></label>';
    modal({ title: 'Tetapkan PJ Tamu', body: b, buttons: [{ label: 'Batal' }, { label: 'Simpan', cls: 'primary', icon: 'save', onClick: async () => {
      const r = await API.write('undangan.setPJ', { ids, pj: b.querySelector('[data-pj]').value.trim() }); if (r.success) { pilihT.clear(); muat(true); } return r.success;
    } }] });
  }

  /** Blast ke WA tiap PJ: 1 pesan siap-teruskan per tamu yang dipegang (+ pengantar berisi urutan tamu). */
  const tamuMilikPJ = (p, hanyaBelum) => D.tamu.filter((t) => pjCocokJS(t.PJUndang, p) && (!hanyaBelum || !SUDAH.includes(t.StatusUndangan)) && t.StatusUndangan !== 'Tidak Hadir')
    .sort((a, b) => ['VVIP', 'VIP', 'DOSEN', 'UMUM'].indexOf(a.Kategori) - ['VVIP', 'VIP', 'DOSEN', 'UMUM'].indexOf(b.Kategori) || (Number(a.Urutan) || 999) - (Number(b.Urutan) || 999) || String(a.Nama).localeCompare(String(b.Nama)));
  // sama persis dengan pjCocok_ di Undangan.gs (v1.3.1: nama PJ bergelar ber-koma dikenali)
  const normNm = (s) => { s = String(s || '').toLowerCase().replace(/['\u2018\u2019`\u02bc"]/g, '').replace(/[^a-z0-9@\s]/g, ' ').replace(/\s+/g, ' ').trim(); let l; do { l = s; s = s.replace(/^(ust(a?dz(ah)?)?|uzt|ustdz|kh|dr|drs|dra|h|hj|prof|ir|bpk|bapak|ibu|bu|pak|sdr|sdri|syaikh|syekh|habib)\s+/, ''); } while (s !== l); return s; };
  const intiNm = (s) => normNm(String(s || '').split(',')[0]);
  const cocokNm = (b, n) => !!b && !!n && (b === n || (n.indexOf(' ') > -1 && (' ' + b + ' ').indexOf(' ' + n + ' ') > -1) || (b.indexOf(' ') > -1 && n.indexOf(b + ' ') === 0 && n.slice(b.length + 1).split(' ').every((x) => x.length <= 4)));
  const pjCocokJS = (pjUndang, p) => {
    if (!pjUndang) return false;
    const nm = normNm(p.nama), inti = intiNm(p.nama), em = String(p.email || '').toLowerCase(), utuh = normNm(pjUndang);
    if (utuh && (utuh === nm || utuh === inti)) return true;
    return String(pjUndang).split(/\s*(?:[,;\/&+]|\bdan\b)\s*/i).some((b) => { if (!b) return false; if (em && b.trim().toLowerCase() === em) return true; const x = normNm(b); return cocokNm(x, nm) || cocokNm(x, inti); });
  };
  function kirimKePJ() {
    const b = document.createElement('div'), PJ = D.pj;
    b.innerHTML = (D.kanal.wa ? '' : '<div class="notice bad mb">' + ic('error') + '<div>WhatsApp (Fonnte) belum aktif. Superadmin: <b>Pengaturan → Notifikasi</b>.</div></div>') +
      (D.gangguanWA ? '<div class="notice bad mb">' + ic('wifi_off') + '<div><b>Pengiriman WhatsApp terakhir ditolak Fonnte:</b> ' + esc(D.gangguanWA.alasan) + '<br>' + solusiWA(D.gangguanWA.alasan) + (D.saya.sa ? ' <button class="btn xs" type="button" data-cekwa>' + ic('smartphone') + 'Cek perangkat</button><span data-cekwainfo class="small"></span>' : '') + '</div></div>' : '') +
      '<p class="small muted" style="margin-top:0">Setiap PJ menerima <b>1 pesan per tamu</b> di WhatsApp-nya — sudah berisi nama & tautan QR tamu itu — lalu tinggal <b>meneruskan (forward)</b> satu per satu.</p>' +
      (PJ.length ? '<div class="col" style="gap:6px;max-height:260px;overflow:auto" data-pjlist>' + PJ.map((p) => '<label class="uitem" style="grid-template-columns:auto minmax(0,1fr) auto;cursor:pointer"><input type="checkbox" data-pjc="' + esc(p.email) + '"' + (hpOk(p.wa) ? ' checked' : ' disabled') + '><div style="min-width:0"><div class="nm">' + esc(p.nama) + '</div><div class="sub">' + (hpOk(p.wa) ? esc(p.wa) : '<span style="color:var(--bad)">no. WA belum diisi (Master Data → Panitia)</span>') + '</div></div><span class="small" data-jml="' + esc(p.email) + '"></span></label>').join('') + '</div>'
        : kosong('Belum ada PJ Tamu', 'Beri penanda <b>PJ Tamu</b> pada panitia di Master Data → Panitia, lalu tetapkan PJ untuk tamu.', 'person_add')) +
      '<div class="row mt" style="gap:16px"><label class="check"><input type="checkbox" data-belum checked> Hanya tamu yang belum terkirim</label><label class="check"><input type="checkbox" data-peng checked> Sertakan pesan pengantar (urutan tamu)</label></div>' +
      '<div class="small mt" data-info></div><div class="wa-preview mt"><div class="bub" data-prev1 style="max-height:200px;overflow:auto;margin-bottom:8px"></div><div class="bub" data-prev2 style="max-height:240px;overflow:auto"></div></div>';
    const g = (s) => b.querySelector(s), dipilih = () => PJ.filter((p) => { const c = b.querySelector('[data-pjc="' + CSS.escape(p.email) + '"]'); return c && c.checked; });
    const segar = () => {
      const hb = g('[data-belum]').checked, pg = g('[data-peng]').checked; let tot = 0, nPJ = 0;
      PJ.forEach((p) => { const n = tamuMilikPJ(p, hb).length, el = b.querySelector('[data-jml="' + CSS.escape(p.email) + '"]'); if (el) el.innerHTML = '<b>' + n + '</b> tamu'; });
      dipilih().forEach((p) => { const n = tamuMilikPJ(p, hb).length; if (n) { tot += n; nPJ++; } });
      g('[data-info]').innerHTML = '<b>' + (tot + (pg ? nPJ : 0)) + ' pesan</b> untuk ' + nPJ + ' PJ (' + tot + ' undangan tamu' + (pg ? ' + ' + nPJ + ' pengantar' : '') + ') · terkirim bertahap lewat antrean.';
      const p0 = dipilih().find((p) => tamuMilikPJ(p, hb).length), l0 = p0 ? tamuMilikPJ(p0, hb) : [];
      g('[data-prev1]').hidden = !pg || !p0; g('[data-prev2]').hidden = !p0;
      if (p0) {
        g('[data-prev1]').textContent = isi(D.templat.pengantarPJ, Object.assign({}, D.vars, { pj: p0.nama, jumlah: l0.length, daftar: l0.map((t, i) => (i + 1) + '. ' + t.Nama + (t.NoWA ? ' — ' + t.NoWA : ' — (no. WA belum ada)')).join('\n'), link_app: base() + '/#/undangan' }));
        g('[data-prev2]').textContent = isi(tplTamu(l0[0]), Object.assign(varsTamu(l0[0]), { pj: p0.nama, pj_wa: p0.wa }));
      }
    };
    b.addEventListener('change', segar);
    b.addEventListener('click', (e) => { const cw = e.target.closest('[data-cekwa]'); if (cw) cekWA(cw); });
    modal({ title: 'Kirim undangan ke WhatsApp PJ Tamu', size: 'wide', body: b, buttons: [{ label: 'Batal' }, { label: 'Masukkan ke antrean', cls: 'primary', icon: 'send', onClick: async () => {
      const pj = dipilih().map((p) => p.email), hb = g('[data-belum]').checked;
      if (!pj.length) { toast('Pilih minimal satu PJ.', 'warn'); return false; }
      if (!D.kanal.wa) { toast('WhatsApp belum aktif.', 'warn'); return false; }
      const r = await API.write('undangan.kirimKePJ', { pj, hanyaBelum: hb, pengantar: g('[data-peng]').checked, base: base() });
      if (r.success) muat(true);
      return r.success;
    } }] });
    segar();
  }

  /* ============================================================ TAB WISUDAWAN & PENDAMPING */
  function renderWis() {
    const W = D.wisudawan, P = D.pendamping, kel = D.saya.kelola, kn = D.kanal;
    isiEl.innerHTML = bannerGagal('wisudawan') + '<div class="grid g2 mb g-hp1"><div class="card lilac"><div class="row sb"><b>' + ic('family_restroom') + ' QR pendamping</b>' + (D.saya.sa ? '<button class="btn sm" data-ketemplat>' + ic('tune') + 'Atur</button>' : '') + '</div>' +
      '<div style="font-size:30px;font-weight:700;margin:6px 0 0" class="num">' + P.jumlah + ' <small style="font-size:14px;font-weight:500">pendamping per wisudawan' + (P.perWisudawan ? ' (atau sesuai kolom per wisudawan)' : '') + '</small></div>' +
      '<div class="small">Berlaku untuk: <b>' + esc(P.layananTeks) + '</b>. Semua tautan dikirim ke wisudawan, lalu wisudawan meneruskan satu tautan untuk satu pendamping.</div></div>' +
      '<div class="card"><b>' + ic('campaign') + ' Kirim undangan wisudawan</b><div class="small muted mt">Pesan memuat tautan QR wisudawan + semua QR pendampingnya. WhatsApp lewat Fonnte & Email lewat Gmail, terkirim bertahap dari antrean.</div>' +
      '<div class="row mt" style="gap:6px">' + pill('WhatsApp ' + (kn.wa ? 'aktif' : 'nonaktif'), kn.wa ? 'ok' : 'mute') + pill('Email ' + (kn.email ? 'aktif' : 'nonaktif'), kn.email ? 'ok' : 'mute') + '<span class="sp"></span>' + (kel ? '<button class="btn sm primary" data-kirimw>' + ic('send') + 'Kirim undangan…</button>' : '') + '</div>' +
      (!kn.wa && !kn.email ? '<div class="tiny muted mt">WA & Email belum aktif — masih bisa kirim manual lewat tombol <b>WA</b> di tiap baris.</div>' : '') + '</div></div>' +
      '<div class="card pad0"><div class="row" style="padding:12px 14px;gap:10px"><div class="search" style="width:min(320px,100%)"><input class="inp" data-qw placeholder="Cari nama / NIM / prodi…" value="' + esc(qW) + '"><button type="button" tabindex="-1">' + ic('search') + '</button></div><span class="sp"></span>' +
      (kel ? '<span class="small muted">' + (pilihW.size ? '<b>' + pilihW.size + '</b> dipilih' : '') + '</span>' : '') + '<button class="btn sm" data-expw>' + ic('download') + 'Ekspor tautan</button></div><div data-listw style="padding:0 14px 14px"></div></div>';
    listWis();
  }
  const wisTersaring = () => D.wisudawan.filter((w) => !qW || [w.Nama, w.NIM, w.prodi, w.prodiSingkat].join(' ').toLowerCase().indexOf(qW) > -1);
  const pillKirim = (s, lbl, alasan) => s ? '<span title="' + esc(alasan || '') + '">' + pill(lbl + ': ' + s, s === 'Terkirim' ? 'ok' : s === 'Gagal' ? 'bad' : 'warn') + '</span>' : '';
  function listWis() {
    const el = isiEl.querySelector('[data-listw]'); if (!el) return;
    const rows = wisTersaring(), per = 40, hal = Math.max(1, Math.ceil(rows.length / per)); halW = Math.min(halW, hal);
    const vis = rows.slice((halW - 1) * per, halW * per), kel = D.saya.kelola;
    el.innerHTML = !rows.length ? kosong('Belum ada wisudawan', 'Isi Master Data → Wisudawan.', 'school') :
      (kel ? '<label class="check small" style="margin:4px 0 8px"><input type="checkbox" data-semuaw' + (vis.length && vis.every((w) => pilihW.has(w.WisudawanID)) ? ' checked' : '') + '> Pilih semua di halaman ini</label>' : '') +
      '<div class="ulist">' + vis.map((w) => '<div class="uitem" data-id="' + esc(w.WisudawanID) + '">' + (kel ? '<input type="checkbox" data-pw="' + esc(w.WisudawanID) + '"' + (pilihW.has(w.WisudawanID) ? ' checked' : '') + ' aria-label="Pilih ' + esc(w.Nama) + '">' : '<span class="av sm">' + esc(SW.inisial(w.Nama)) + '</span>') +
        '<div style="min-width:0"><div class="nm">' + esc(w.Nama) + '</div><div class="sub">' + esc([w.NIM, w.prodiSingkat || w.prodi].filter(Boolean).join(' · ')) + '</div><div class="row" style="gap:4px;margin-top:4px">' + pill(w.pendamping.length + ' pendamping', 'lilac') +
        (w.NoWA ? '' : '<span class="tiny" style="color:var(--warn)">tanpa no. WA</span>') + (w.Email ? '' : '<span class="tiny muted">tanpa email</span>') + pillKirim(w.kirim.wa, 'WA', w.kirim.waAlasan) + pillKirim(w.kirim.email, 'Email', w.kirim.emailAlasan) + '</div></div>' +
        '<div class="uak"><button class="btn sm" data-a="tautan" title="Tautan & QR">' + ic('qr_code_2') + '<span class="desk-only">Tautan</span></button><button class="btn sm wa" data-a="waw" title="Kirim manual lewat WhatsApp Anda"' + (w.Token ? '' : ' disabled') + '>' + ic('send') + 'WA</button></div></div>').join('') + '</div>' +
      (hal > 1 ? '<div class="pager" style="border:0;padding:10px 0 0"><span>' + angka(rows.length) + ' wisudawan</span><span class="row" style="gap:4px"><button class="btn xs" data-phw="-1"' + (halW < 2 ? ' disabled' : '') + '>‹</button><span>' + halW + ' / ' + hal + '</span><button class="btn xs" data-phw="1"' + (halW >= hal ? ' disabled' : '') + '>›</button></span></div>' : '<div class="tiny muted" style="padding-top:8px">' + angka(rows.length) + ' wisudawan</div>');
  }
  async function tautanWis(w) {
    const b = document.createElement('div');
    const item = (judul, tok, teks, sub) => '<div class="card flat" style="padding:12px"><div class="row" style="flex-wrap:nowrap;align-items:flex-start"><div class="qrbox" style="padding:4px"><img data-qrt="' + tok + '" alt="QR" style="width:76px;height:76px"></div><div style="min-width:0;flex:1"><b>' + esc(judul) + '</b>' + (sub ? '<div class="tiny muted">' + esc(sub) + '</div>' : '') + '<div class="tiny kbd" style="display:inline-block;margin:4px 0;word-break:break-all">' + esc(link(tok)) + '</div>' +
      '<div class="row" style="gap:6px"><button class="btn xs" data-cp="' + esc(link(tok)) + '">' + ic('link') + 'Salin tautan</button><button class="btn xs" data-cpt="' + encodeURIComponent(teks) + '">' + ic('content_copy') + 'Salin pesan</button><a class="btn xs wa" target="_blank" rel="noopener" href="https://wa.me/?text=' + encodeURIComponent(teks) + '">' + ic('share') + 'Bagikan WA</a><button class="btn xs" data-dl="' + tok + '" data-nm="' + esc(judul) + '">' + ic('download') + 'QR</button></div></div></div></div>';
    b.innerHTML = '<p class="small muted" style="margin-top:0">Satu tautan untuk satu orang. Pendamping memindai QR-nya sendiri untuk ' + esc(D.pendamping.layananTeks) + '.</p><div class="col" style="gap:10px">' +
      item('Wisudawan · ' + w.Nama, w.Token, isi(D.tplWisudawan.pesan, varsWis(w)), [w.NIM, w.prodi].filter(Boolean).join(' · ')) +
      w.pendamping.map((tok, i) => item('Pendamping ' + (i + 1) + ' · ' + w.Nama, tok, isi(D.templat.pendamping, varsPdp(w, i + 1)), 'Berlaku untuk ' + D.pendamping.layananTeks)).join('') + '</div>';
    modal({ title: 'Tautan & QR — ' + esc(w.Nama), size: 'wide', body: b });
    b.addEventListener('click', async (e) => {
      const c = e.target.closest('[data-cp]'); if (c && await salin(c.dataset.cp)) toast('Tautan disalin.', 'ok');
      const ct = e.target.closest('[data-cpt]'); if (ct && await salin(decodeURIComponent(ct.dataset.cpt))) toast('Pesan disalin.', 'ok');
      const d = e.target.closest('[data-dl]'); if (d) unduh(await qrDataUrl(d.dataset.dl, 720), 'QR ' + d.dataset.nm + '.png');
    });
    for (const img of b.querySelectorAll('[data-qrt]')) img.src = await qrDataUrl(img.dataset.qrt, 220);
  }
  function kirimWisModal() {
    const kn = D.kanal, terpilih = D.wisudawan.filter((w) => pilihW.has(w.WisudawanID)), belum = D.wisudawan.filter((w) => !w.kirim.wa && !w.kirim.email);
    const grup = [['pilih', 'Yang dipilih', terpilih], ['belum', 'Belum pernah dikirim', belum], ['semua', 'Semua wisudawan', D.wisudawan]].filter((g) => g[0] !== 'pilih' || terpilih.length);
    const b = document.createElement('div');
    b.innerHTML = (kn.wa || kn.email ? '' : '<div class="notice bad mb">' + ic('error') + '<div>WhatsApp & Email belum aktif. Superadmin: <b>Pengaturan → Notifikasi</b>. Sementara itu gunakan tombol <b>WA</b> (manual) di tiap baris.</div></div>') +
      '<div class="form"><label class="field"><span>Kirim ke</span><select class="inp" data-sas>' + grup.map((g) => '<option value="' + g[0] + '">' + g[1] + ' (' + g[2].length + ')</option>').join('') + '</select></label>' +
      '<div class="field"><span>Kanal</span><div class="row" style="gap:16px;min-height:40px"><label class="check"><input type="checkbox" data-kwa' + (kn.wa ? ' checked' : ' disabled') + '> WhatsApp' + (kn.wa ? '' : ' <span class="tiny muted">(nonaktif)</span>') + '</label><label class="check"><input type="checkbox" data-kem' + (kn.email ? ' checked' : ' disabled') + '> Email' + (kn.email ? '' : ' <span class="tiny muted">(nonaktif)</span>') + '</label></div></div></div>' +
      '<div class="small mt" data-info></div><div class="wa-preview mt"><div class="bub" data-prev style="max-height:320px;overflow:auto"></div></div>' + (D.saya.sa ? '<div class="tiny muted mt">Ubah isi pesan di tab <b>Templat & Pendamping</b>.</div>' : '');
    const g = (s) => b.querySelector(s), daftar = () => (grup.find((x) => x[0] === g('[data-sas]').value) || [0, 0, []])[2];
    const segar = () => {
      const p = daftar(), wa = g('[data-kwa]').checked, em = g('[data-kem]').checked;
      g('[data-info]').innerHTML = '<b>' + p.length + ' wisudawan</b> · ' + p.filter((w) => hpOk(w.NoWA)).length + ' punya WhatsApp · ' + p.filter((w) => /@/.test(w.Email)).length + ' punya email' + (!wa && !em ? ' · <span style="color:var(--bad)">pilih minimal satu kanal</span>' : '');
      const c = p[0] || D.wisudawan[0];
      g('[data-prev]').textContent = c ? (em ? '✉ ' + isi(D.tplWisudawan.subjek, varsWis(c)) + '\n\n' : '') + isi(D.tplWisudawan.pesan, varsWis(c)) : '(belum ada wisudawan)';
    };
    b.addEventListener('change', segar);
    modal({ title: 'Kirim undangan wisudawan', size: 'wide', body: b, buttons: [{ label: 'Batal' }, { label: 'Masukkan ke antrean', cls: 'primary', icon: 'send', onClick: async () => {
      const p = daftar(), kanal = { wa: g('[data-kwa]').checked, email: g('[data-kem]').checked };
      if (!p.length) { toast('Tidak ada wisudawan pada pilihan ini.', 'warn'); return false; }
      if (!kanal.wa && !kanal.email) { toast('Pilih kanal WhatsApp dan/atau Email.', 'warn'); return false; }
      if (!(await konfirmasi('Kirim undangan ke <b>' + p.length + ' wisudawan</b> lewat ' + [kanal.wa && 'WhatsApp', kanal.email && 'Email'].filter(Boolean).join(' & ') + '?', { ya: 'Kirim' }))) return false;
      const r = await API.write('undangan.kirimWisudawan', { ids: p.map((w) => w.WisudawanID), kanal, base: base() });
      if (r.success) { pilihW.clear(); muat(true); }
      return r.success;
    } }] });
    segar();
  }

  /* ============================================================ TAB TEMPLAT & PENDAMPING (Superadmin) */
  function chips(jenis) {
    return '<div class="chipset phchips mt" data-chips="' + jenis + '">' + [].concat(D.placeholder[jenis] || [], D.placeholder.kegiatan.slice(0, 6)).map((p) => '<button type="button" class="chip" data-ins="' + p[0] + '" title="' + esc(p[1]) + '">{' + p[0] + '}</button>').join('') + '</div>';
  }
  function renderTemplat() {
    if (!draf) draf = { tamu: Object.assign({}, D.templat.tamu), pendamping: D.templat.pendamping, pengantarPJ: D.templat.pengantarPJ, ws: D.tplWisudawan.subjek, wp: D.tplWisudawan.pesan, kat: 'BAWAAN' };
    const P = D.pendamping;
    isiEl.innerHTML =
      '<div class="card lilac mb"><div class="row sb"><b>' + ic('family_restroom') + ' QR pendamping — angkatan ini</b>' + (P.diatur ? pill('diatur', 'ok') : pill('bawaan', 'mute')) + '</div>' +
      '<div class="grid g3 mt g-hp1"><label class="field"><span>Jumlah pendamping per wisudawan</span><select class="inp" data-pj-n>' + Array.from({ length: P.maks + 1 }, (_, i) => '<option value="' + i + '"' + (i === P.jumlah ? ' selected' : '') + '>' + (i ? i + ' pendamping' : 'Tidak ada (QR pendamping nonaktif)') + '</option>').join('') + '</select></label>' +
      '<label class="field"><span>Berbeda per wisudawan?</span><select class="inp" data-pj-per><option value="0"' + (P.perWisudawan ? '' : ' selected') + '>Tidak — sama untuk semua</option><option value="1"' + (P.perWisudawan ? ' selected' : '') + '>Ya — ikuti kolom "Jumlah pendamping" bila diisi</option></select></label>' +
      '<div class="field"><span>QR pendamping berlaku untuk</span><div class="chipset" style="min-height:40px;align-items:center">' + LAYANAN.map((l) => '<label class="chip check"><input type="checkbox" data-pj-ly="' + l[0] + '"' + (P.layanan.includes(l[0]) ? ' checked' : '') + '>' + l[1] + '</label>').join('') + '</div></div></div>' +
      '<div class="row mt"><span class="tiny" style="flex:1;min-width:220px">' + ic('info') + ' Mengurangi jumlah membuat tautan pendamping nomor terbesar tidak berlaku lagi. Foto keluarga biasanya memakai QR wisudawan (pendamping ikut dihitung).</span><button class="btn dark sm" data-simpanpdp>' + ic('save') + 'Simpan pendamping</button></div></div>' +

      '<div class="grid g2 g-hp1" style="align-items:start"><div class="col" style="gap:16px">' +
      '<div class="card"><b>' + ic('mail') + ' Templat pesan PJ Tamu</b><div class="small muted">Dipakai PJ Tamu saat menekan <b>Kirim WA</b>. Kategori tanpa templat khusus memakai <b>Bawaan</b>.</div>' +
      '<div class="seg mt" data-kat>' + D.kategori.map((k) => '<button data-v="' + k + '" class="' + (k === draf.kat ? 'on' : '') + '">' + (k === 'BAWAAN' ? 'Bawaan (semua)' : KAT[k]) + (k !== 'BAWAAN' && draf.tamu[k] ? ' ●' : '') + '</button>').join('') + '</div>' +
      '<textarea class="inp mt" rows="13" data-tt style="font-size:13px;line-height:1.5" placeholder="Kosong = memakai templat Bawaan">' + esc(draf.tamu[draf.kat] || '') + '</textarea>' + chips('tamu') + '<div class="tiny" data-warn-tamu></div>' +
      '<div class="row mt" style="gap:6px"><button class="btn xs" data-reset="tamu">' + ic('restart_alt') + (draf.kat === 'BAWAAN' ? 'Kembalikan bawaan' : 'Kosongkan (pakai Bawaan)') + '</button></div></div>' +

      '<div class="card"><b>' + ic('forward_to_inbox') + ' Templat pengantar "Kirim ke WA PJ"</b><div class="small muted">Pesan pertama yang diterima PJ sebelum pesan-pesan tamunya: berisi urutan tamu yang harus diteruskan.</div>' +
      '<textarea class="inp mt" rows="8" data-tg style="font-size:13px;line-height:1.5">' + esc(draf.pengantarPJ) + '</textarea>' + chips('pengantar') + '<div class="tiny" data-warn-pengantar></div>' +
      '<div class="row mt"><button class="btn xs" data-reset="peng">' + ic('restart_alt') + 'Kembalikan bawaan</button></div></div>' +

      '<div class="card"><b>' + ic('school') + ' Templat undangan wisudawan (WA & Email)</b><div class="small muted">Dikirim ke wisudawan; berisi tautan QR wisudawan & semua pendampingnya. Sama dengan baris "Undangan wisudawan" di Pengaturan → Notifikasi.</div>' +
      '<label class="field mt"><span>Subjek email</span><input class="inp" data-ws value="' + esc(draf.ws) + '"></label><textarea class="inp mt" rows="12" data-wp style="font-size:13px;line-height:1.5">' + esc(draf.wp) + '</textarea>' + chips('wisudawan') + '<div class="tiny" data-warn-wisudawan></div>' +
      '<div class="row mt"><button class="btn xs" data-reset="wis">' + ic('restart_alt') + 'Kembalikan bawaan</button></div></div>' +

      '<div class="card"><b>' + ic('share') + ' Templat pesan pendamping</b><div class="small muted">Muncul di halaman undangan wisudawan (tab <b>Pendamping</b>) saat wisudawan membagikan QR ke tiap pendamping.</div>' +
      '<textarea class="inp mt" rows="9" data-tp style="font-size:13px;line-height:1.5">' + esc(draf.pendamping) + '</textarea>' + chips('pendamping') + '<div class="tiny" data-warn-pendamping></div>' +
      '<div class="row mt"><button class="btn xs" data-reset="pdp">' + ic('restart_alt') + 'Kembalikan bawaan</button></div></div>' +
      '<div class="row end"><button class="btn primary" data-simpantpl>' + ic('save') + 'Simpan semua templat</button></div></div>' +

      '<div class="col" style="gap:16px;position:sticky;top:0"><div class="card cream"><div class="row sb"><b>' + ic('visibility') + ' Pratinjau</b><select class="inp sm" data-prevj style="max-width:200px"><option value="tamu">Pesan tamu</option><option value="pengantar">Pengantar ke WA PJ</option><option value="wisudawan">Undangan wisudawan</option><option value="pendamping">Pesan pendamping</option></select></div>' +
      '<div class="wa-preview mt"><div class="bub" data-prevbox style="max-height:520px;overflow:auto"></div></div><div class="tiny muted mt" data-prevket></div></div><div data-panduan></div></div></div>';
    renderPanduan(isiEl.querySelector('[data-panduan]'));
    pratinjau();
  }
  function ambilDraf() {
    const g = (s) => isiEl.querySelector(s); if (!g('[data-tt]')) return;
    draf.tamu[draf.kat] = g('[data-tt]').value; draf.ws = g('[data-ws]').value; draf.wp = g('[data-wp]').value; draf.pendamping = g('[data-tp]').value; draf.pengantarPJ = g('[data-tg]').value;
  }
  function pratinjau() {
    const g = (s) => isiEl.querySelector(s); if (!g('[data-prevbox]')) return;
    ambilDraf();
    const j = g('[data-prevj]').value, T = Object.assign({}, D.templat.tamu, draf.tamu);
    const contohT = D.tamu.find((t) => t.Kategori === draf.kat && t.Token) || D.tamu.find((t) => t.Token) || { Nama: 'Dr. H. Contoh Tamu, M.A.', Kategori: draf.kat === 'BAWAAN' ? 'VIP' : draf.kat, Jabatan: 'Ketua Yayasan', Instansi: 'Yayasan Contoh', Token: 'CONTOHKODE' };
    const contohW = D.wisudawan[0] || { Nama: 'Contoh Wisudawan', NIM: '2210001', prodi: 'Program Studi', Token: 'CONTOHKODE', pendamping: Array.from({ length: D.pendamping.jumlah }, (_, i) => '1' + (i + 1) + 'CONTOH00') };
    let teks = '', ket = '';
    if (j === 'tamu') { teks = isi(tplTamu(contohT, T), varsTamu(contohT)); ket = 'Contoh untuk ' + contohT.Nama + ' (' + (KAT[contohT.Kategori] || contohT.Kategori) + ')' + ((T[contohT.Kategori] || '').trim() ? ' · templat khusus kategori' : ' · templat Bawaan'); }
    if (j === 'wisudawan') { teks = '✉ ' + isi(draf.ws, varsWis(contohW)) + '\n\n' + isi(draf.wp, varsWis(contohW)); ket = 'Contoh untuk ' + contohW.Nama; }
    if (j === 'pendamping') { teks = isi(draf.pendamping, varsPdp(contohW, 1)); ket = 'Contoh pendamping ke-1 dari ' + contohW.Nama; }
    if (j === 'pengantar') { const l = D.tamu.slice(0, 3); teks = isi(draf.pengantarPJ, Object.assign({}, D.vars, { pj: (D.pj[0] || {}).nama || 'Nama PJ', jumlah: l.length || 3, daftar: (l.length ? l : [{ Nama: 'Tamu A', NoWA: '0812…' }, { Nama: 'Tamu B' }]).map((t, i) => (i + 1) + '. ' + t.Nama + (t.NoWA ? ' — ' + t.NoWA : ' — (no. WA belum ada)')).join('\n'), link_app: base() + '/#/undangan' })); ket = 'Contoh pengantar untuk ' + ((D.pj[0] || {}).nama || 'PJ'); }
    g('[data-prevbox]').textContent = teks || '(kosong)'; g('[data-prevket]').textContent = ket;
    [['tamu', draf.tamu[draf.kat] || ''], ['pengantar', draf.pengantarPJ], ['wisudawan', draf.ws + ' ' + draf.wp], ['pendamping', draf.pendamping]].forEach(([k, t]) => {
      const w = g('[data-warn-' + k + ']'), x = placeholderTakDikenal(t, k);
      if (w) w.innerHTML = x.length ? '<span style="color:var(--bad)">' + ic('warning') + ' Placeholder tidak dikenal (akan kosong): ' + x.map((y) => '<code>{' + esc(y) + '}</code>').join(' ') + '</span>' : '';
    });
  }
  function renderPanduan(el, penuh) {
    if (!el) return;
    const tbl = (judul, list, ket) => '<details class="card flat"' + (penuh ? ' open' : '') + '><summary style="cursor:pointer;font-weight:600">' + judul + '</summary>' + (ket ? '<div class="tiny muted mt">' + ket + '</div>' : '') + '<div class="tbl-wrap mt"><table class="tbl compact"><thead><tr><th>Placeholder</th><th>Arti</th><th>Contoh</th></tr></thead><tbody>' +
      list.map((p) => '<tr><td><code>{' + esc(p[0]) + '}</code></td><td>' + esc(p[1]) + '</td><td class="small muted">' + esc(p[2] || '') + '</td></tr>').join('') + '</tbody></table></div></details>';
    el.innerHTML = '<div class="card"><b>' + ic('menu_book') + ' Panduan placeholder</b><div class="small muted mt">Tulis placeholder dengan kurung kurawal, mis. <code>{nama}</code>. Saat pesan dibuat, placeholder diganti data tiap orang. Placeholder yang kosong tidak meninggalkan baris kosong berlebih. Teks <code>*tebal*</code> dan <code>_miring_</code> dipahami WhatsApp.</div>' +
      '<div class="col mt" style="gap:8px">' + tbl('Pesan tamu (PJ Tamu)', D.placeholder.tamu, 'Setiap tamu mendapat {link} & {kode} miliknya sendiri — QR tamu ada di tautan itu.') +
      tbl('Undangan wisudawan', D.placeholder.wisudawan, 'Pakai {link_pendamping} untuk daftar semua tautan, atau {link_pendamping_1} … {link_pendamping_5} satu per satu.') +
      tbl('Pengantar "Kirim ke WA PJ"', D.placeholder.pengantar, 'Dikirim ke WhatsApp PJ sebelum pesan-pesan tamunya (pesan tamu memakai templat Pesan tamu).') +
      tbl('Pesan pendamping (dibagikan wisudawan)', D.placeholder.pendamping) + tbl('Semua pesan — data acara', D.placeholder.kegiatan, 'Variabel kegiatan lain (Kegiatan & Arsip → Variabel) juga bisa dipakai dengan namanya sendiri.') + '</div></div>';
  }
  async function simpanTemplat() {
    ambilDraf();
    const bad = [['tamu', Object.values(draf.tamu).join(' ')], ['pengantar', draf.pengantarPJ], ['wisudawan', draf.ws + ' ' + draf.wp], ['pendamping', draf.pendamping]].flatMap(([k, t]) => placeholderTakDikenal(t, k));
    if (bad.length && !(await konfirmasi('Ada placeholder yang tidak dikenal: ' + [...new Set(bad)].map((x) => '<code>{' + esc(x) + '}</code>').join(' ') + '. Placeholder itu akan kosong di pesan. Tetap simpan?', { ya: 'Tetap simpan' }))) return;
    if (!/\{link\}/.test(draf.tamu.BAWAAN || D.templat.bawaan.tamu)) { if (!(await konfirmasi('Templat Bawaan tamu tidak memuat <code>{link}</code> — tamu tidak akan menerima tautan QR. Tetap simpan?', { ya: 'Tetap simpan' }))) return; }
    const r = await API.write('undangan.templat', { tamu: draf.tamu, pendamping: draf.pendamping, pengantarPJ: draf.pengantarPJ, wisudawan: { subjek: draf.ws, pesan: draf.wp } });
    if (r.success) { draf = null; muat(true); }
  }

  /* ============================================================ peristiwa */
  view.addEventListener('click', async (e) => {
    const t0 = e.target.closest('[data-t]'); if (t0) { ambilDraf(); tab = t0.dataset.t; render(); return; }
    if (e.target.closest('[data-segar]')) return muat(true);
    const ul = e.target.closest('[data-ulang]');
    if (ul) { ul.disabled = true; const r = await API.write('undangan.ulang', { jenis: ul.dataset.ulang }); ul.disabled = false; if (r.success) muat(true); return; }
    const cw = e.target.closest('[data-cekwa]'); if (cw) return cekWA(cw);
    const fs = e.target.closest('[data-fs]'); if (fs) { fStatus = fStatus === fs.dataset.fs ? '' : fs.dataset.fs; halT = 1; renderTamu(); return; }
    const ph = e.target.closest('[data-ph]'); if (ph) { halT += Number(ph.dataset.ph); listTamu(); return; }
    const phw = e.target.closest('[data-phw]'); if (phw) { halW += Number(phw.dataset.phw); listWis(); return; }
    const a = e.target.closest('[data-a]');
    if (a) {
      const id = a.closest('[data-id]').dataset.id;
      if (a.dataset.a === 'wa') { const t = D.tamu.find((x) => x.TamuID === id); if (!t.NoWA) return composer(t); return kirimWA(t); }
      if (a.dataset.a === 'tandai') { tandai([id], 'Terkirim'); renderTamu(); toast('Ditandai terkirim.', 'ok'); return; }
      if (a.dataset.a === 'pesan') return composer(D.tamu.find((x) => x.TamuID === id));
      const w = D.wisudawan.find((x) => x.WisudawanID === id);
      if (a.dataset.a === 'tautan') return tautanWis(w);
      if (a.dataset.a === 'waw') { window.open(waUrl(w.NoWA, isi(D.tplWisudawan.pesan, varsWis(w))), '_blank', 'noopener'); return; }
    }
    if (e.target.closest('[data-setpj]')) return setPJ();
    if (e.target.closest('[data-kepj]')) return kirimKePJ();
    if (e.target.closest('[data-kirimw]')) return kirimWisModal();
    if (e.target.closest('[data-ketemplat]')) { tab = 'templat'; render(); return; }
    if (e.target.closest('[data-expt]')) return SW.eksporXLSX(tamuTersaring().map((t) => ({ Nama: t.Nama, Kategori: KAT[t.Kategori] || t.Kategori, Jabatan: t.Jabatan, Instansi: t.Instansi, WhatsApp: t.NoWA, 'PJ Undang': t.PJUndang, Status: t.StatusUndangan, Tautan: t.Token ? link(t.Token) : '', Pesan: t.Token ? pesanTamu(t) : '' })), 'Undangan-Tamu-' + new Date().toISOString().slice(0, 10), 'Undangan');
    if (e.target.closest('[data-expw]')) return SW.eksporXLSX(wisTersaring().map((w) => { const o = { Nama: w.Nama, NIM: w.NIM, Prodi: w.prodi, WhatsApp: w.NoWA, Email: w.Email, Tautan: w.Token ? link(w.Token) : '' }; w.pendamping.forEach((t, i) => { o['Pendamping ' + (i + 1)] = link(t); }); return o; }), 'Undangan-Wisudawan-' + new Date().toISOString().slice(0, 10), 'Wisudawan');
    // templat
    const k = e.target.closest('[data-kat] [data-v]'); if (k) { ambilDraf(); draf.kat = k.dataset.v; renderTemplat(); return; }
    const ins = e.target.closest('[data-ins]');
    if (ins) {
      const jenis = ins.closest('[data-chips]').dataset.chips, ta = isiEl.querySelector({ tamu: '[data-tt]', wisudawan: '[data-wp]', pendamping: '[data-tp]', pengantar: '[data-tg]' }[jenis]);
      const s = ta.selectionStart == null ? ta.value.length : ta.selectionStart, v = '{' + ins.dataset.ins + '}';
      ta.value = ta.value.slice(0, s) + v + ta.value.slice(ta.selectionEnd == null ? s : ta.selectionEnd); ta.focus(); ta.selectionStart = ta.selectionEnd = s + v.length;
      isiEl.querySelector('[data-prevj]').value = jenis; pratinjau(); return;
    }
    const rs = e.target.closest('[data-reset]');
    if (rs) {
      ambilDraf();
      if (rs.dataset.reset === 'tamu') draf.tamu[draf.kat] = draf.kat === 'BAWAAN' ? D.templat.bawaan.tamu : '';
      if (rs.dataset.reset === 'wis') { draf.ws = D.tplWisudawan.subjekDefault; draf.wp = D.tplWisudawan.pesanDefault; }
      if (rs.dataset.reset === 'pdp') draf.pendamping = D.templat.bawaan.pendamping;
      if (rs.dataset.reset === 'peng') draf.pengantarPJ = D.templat.bawaan.pengantarPJ;
      renderTemplat(); toast('Dikembalikan — tekan "Simpan semua templat" untuk menerapkan.', 'info'); return;
    }
    if (e.target.closest('[data-simpantpl]')) return simpanTemplat();
    if (e.target.closest('[data-simpanpdp]')) {
      const g = (s) => isiEl.querySelector(s), j = Number(g('[data-pj-n]').value), ly = [...isiEl.querySelectorAll('[data-pj-ly]:checked')].map((x) => x.dataset.pjLy).reduce((a, x) => a.concat(x === 'HADIR' ? ['HADIR', 'SNACK'] : [x]), []);
      if (j < D.pendamping.jumlah && !(await konfirmasi('Kurangi pendamping dari ' + D.pendamping.jumlah + ' menjadi ' + j + '? Tautan QR pendamping ke-' + (j + 1) + ' dst. yang sudah dibagikan <b>tidak berlaku lagi</b>.', { ya: 'Ya, kurangi', bahaya: true }))) return;
      const r = await API.write('pendamping.atur', { jumlah: j, perWisudawan: g('[data-pj-per]').value === '1', layanan: ly });
      if (r.success) { ambilDraf(); muat(true); }
    }
  });
  view.addEventListener('input', debounce((e) => {
    if (e.target.matches('[data-q]')) { q = e.target.value.trim().toLowerCase(); halT = 1; listTamu(); }
    if (e.target.matches('[data-qw]')) { qW = e.target.value.trim().toLowerCase(); halW = 1; listWis(); }
    if (e.target.matches('[data-tt],[data-ws],[data-wp],[data-tp],[data-tg]')) { const j = e.target.matches('[data-tt]') ? 'tamu' : e.target.matches('[data-tp]') ? 'pendamping' : e.target.matches('[data-tg]') ? 'pengantar' : 'wisudawan'; const s = isiEl.querySelector('[data-prevj]'); if (s) s.value = j; pratinjau(); }
  }, 200));
  view.addEventListener('change', (e) => {
    if (e.target.matches('[data-fpj]')) { fPJ = e.target.value; halT = 1; listTamu(); return; }
    if (e.target.matches('[data-pt]')) { e.target.checked ? pilihT.add(e.target.dataset.pt) : pilihT.delete(e.target.dataset.pt); const b = isiEl.querySelector('[data-setpj]'); if (b) { b.disabled = !pilihT.size; b.innerHTML = ic('person_add') + 'Tetapkan PJ' + (pilihT.size ? ' (' + pilihT.size + ')' : ''); } return; }
    if (e.target.matches('[data-semuat]')) { const rows = tamuTersaring().slice((halT - 1) * 40, halT * 40); rows.forEach((t) => e.target.checked ? pilihT.add(t.TamuID) : pilihT.delete(t.TamuID)); renderTamu(); return; }
    if (e.target.matches('[data-pw]')) { e.target.checked ? pilihW.add(e.target.dataset.pw) : pilihW.delete(e.target.dataset.pw); return; }
    if (e.target.matches('[data-semuaw]')) { wisTersaring().slice((halW - 1) * 40, halW * 40).forEach((w) => e.target.checked ? pilihW.add(w.WisudawanID) : pilihW.delete(w.WisudawanID)); listWis(); return; }
    if (e.target.matches('[data-prevj]')) pratinjau();
  });

  /* ============================================================ muat */
  const muat = (fresh) => SWR.load('undangan.data', {}, (d, c, err) => {
    if (err) { isiEl.innerHTML = '<div class="card">' + kosong('Tidak dapat memuat', esc(err.message), 'error') + '</div>'; return; }
    D = d; render();
    if (!tokenDiminta && (D.tamu.some((t) => !t.Token) || D.wisudawan.some((w) => !w.Token))) { tokenDiminta = true; API.write('undangan.token', {}, { silent: true }).then((r) => { if (r.success && r.data.dibuat) muat(true); }); }
  }, { maxAge: 15000, fresh });
  await muat();
  App.every(30000, () => { if (SW.Activity.due('undangan', 30000, 120000) && tab !== 'templat' && !document.querySelector('.overlay')) muat(); });
});
