/* Deniz'in Gökyüzü: çizim. Perspektif izdüşüm: büyük daireler ekranda düz çizgi olur. */
(function () {
  "use strict";
  const D = Math.PI / 180;
  const C = {
    tuval: null, ctx: null, W: 0, H: 0, dpr: 1,
    f: 600,                 // odak (CSS piksel)
    gorus: 60,              // kamera kapalıyken uzun kenar görüş açısı (derece)
    kameraGorus: 68,        // kamera videosunun uzun kenar görüş açısı (ayarlanabilir)
    video: null, kameraAcik: false,
    nesneler: [],           // son karede çizilen tıklanabilir nesneler
    secili: null, hedef: null, nisan: null,
    ayar: null,             // DG.ana.ayar
  };
  const RENK = ["#9bb0ff", "#c3d1ff", "#f4f5ff", "#fff3e4", "#ffd9ac", "#ffb46e"];
  const renkSinifi = bv => bv < 0 ? 0 : bv < 0.3 ? 1 : bv < 0.6 ? 2 : bv < 0.9 ? 3 : bv < 1.3 ? 4 : 5;
  C.yildizRengi = bv => RENK[renkSinifi(bv)];

  C.kur = tuval => {
    C.tuval = tuval; C.ctx = tuval.getContext("2d");
    // tuval CSS ile tam ekran; çizim tamponu gerçek boyuta göre (adres çubuğu açılıp kapanınca da)
    const boyut = () => {
      C.dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      C.W = tuval.clientWidth || window.innerWidth; C.H = tuval.clientHeight || window.innerHeight;
      tuval.width = Math.round(C.W * C.dpr); tuval.height = Math.round(C.H * C.dpr);
    };
    if (window.ResizeObserver) new ResizeObserver(boyut).observe(tuval);
    window.addEventListener("resize", boyut);
    boyut();
  };

  function odakHesapla() {
    const v = C.video;
    if (C.kameraAcik && v && v.videoWidth) {
      const s = Math.max(C.W / v.videoWidth, C.H / v.videoHeight);
      const uzun = Math.max(v.videoWidth, v.videoHeight);
      C.f = s * (uzun / 2) / Math.tan(C.kameraGorus / 2 * D);
    } else {
      C.f = (Math.max(C.W, C.H) / 2) / Math.tan(C.gorus / 2 * D);
    }
  }

  /* dünya vektörü -> ekran {x, y, z} (z<=0 arkada) */
  let F, R, U, cx, cy;
  function izdus(v) {
    const z = v[0] * F[0] + v[1] * F[1] + v[2] * F[2];
    if (z <= 0.01) return null;
    const x = v[0] * R[0] + v[1] * R[1] + v[2] * R[2];
    const y = v[0] * U[0] + v[1] * U[1] + v[2] * U[2];
    return { x: cx + C.f * x / z, y: cy - C.f * y / z, z };
  }
  /* arkada kalan noktayı çok uzağa iten izdüşüm (dolgu çokgenleri için) */
  function izdusZorla(v) {
    let z = v[0] * F[0] + v[1] * F[1] + v[2] * F[2];
    const x = v[0] * R[0] + v[1] * R[1] + v[2] * R[2];
    const y = v[0] * U[0] + v[1] * U[1] + v[2] * U[2];
    z = Math.max(z, 0.03);
    return [cx + C.f * x / z, cy - C.f * y / z];
  }
  C.izdus = v => izdus(v);
  /* ekran noktası -> dünya yönü */
  C.geriIzdus = (sx, sy) => {
    const X = (sx - cx) / C.f, Y = -(sy - cy) / C.f;
    const v = [0, 1, 2].map(i => X * R[i] + Y * U[i] + F[i]);
    const n = Math.hypot(v[0], v[1], v[2]);
    return v.map(a => a / n);
  };
  const ekranda = (p, pay = 40) => p && p.x > -pay && p.x < C.W + pay && p.y > -pay && p.y < C.H + pay;

  function yaziCiz(ctx, metin, x, y, boy, renk, hiza = "center", kalin = true) {
    ctx.font = `${kalin ? "700 " : ""}${boy}px system-ui, -apple-system, "Segoe UI", sans-serif`;
    ctx.textAlign = hiza; ctx.textBaseline = "middle";
    ctx.lineWidth = Math.max(3, boy / 4); ctx.strokeStyle = "rgba(0,0,0,0.75)"; ctx.lineJoin = "round";
    ctx.strokeText(metin, x, y);
    ctx.fillStyle = renk; ctx.fillText(metin, x, y);
  }
  C.yaziCiz = yaziCiz;

  /* Etiketler önce toplanır, sonra önceliğe göre üst üste binmeyenler yazılır */
  let etiketler = [];
  function etiket(metin, x, y, boy, renk, hiza = "center", kalin = true, oncelik = 1) {
    etiketler.push({ metin, x, y, boy, renk, hiza, kalin, oncelik });
  }
  function etiketleriYaz(ctx) {
    etiketler.sort((a, b) => b.oncelik - a.oncelik);
    const dolu = [];
    for (const e of etiketler) {
      ctx.font = `${e.kalin ? "700 " : ""}${e.boy}px system-ui, -apple-system, "Segoe UI", sans-serif`;
      const w = ctx.measureText(e.metin).width + 6, h = e.boy + 4;
      const x0 = e.hiza === "left" ? e.x - 3 : e.x - w / 2, y0 = e.y - h / 2;
      if (dolu.some(d => x0 < d[2] && x0 + w > d[0] && y0 < d[3] && y0 + h > d[1])) continue;
      dolu.push([x0, y0, x0 + w, y0 + h]);
      yaziCiz(ctx, e.metin, e.x, e.y, e.boy, e.renk, e.hiza, e.kalin);
    }
    etiketler = [];
  }

  /* Ufuk: ekranda düz bir çizgi. Toprak yarım düzlemini doldur. */
  function ufukCiz(ctx, kameraAcik) {
    const u = [0, 0, 1];
    const a = (u[0] * R[0] + u[1] * R[1] + u[2] * R[2]) / C.f;   // X katsayısı (ekran x için)
    const b = -(u[0] * U[0] + u[1] * U[1] + u[2] * U[2]) / C.f;  // ekran y için
    const c0 = u[0] * F[0] + u[1] * F[1] + u[2] * F[2];
    // g(sx,sy) = a*(sx-cx) + b*(sy-cy) + c0 ; < 0 toprak
    const g = (x, y) => a * (x - cx) + b * (y - cy) + c0;
    const koseler = [[0, 0], [C.W, 0], [C.W, C.H], [0, C.H]];
    const poli = [], kesis = [];
    for (let i = 0; i < 4; i++) {
      const p = koseler[i], q = koseler[(i + 1) % 4];
      const gp = g(p[0], p[1]), gq = g(q[0], q[1]);
      if (gp < 0) poli.push(p);
      if ((gp < 0) !== (gq < 0)) {
        const t = gp / (gp - gq);
        const k = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
        poli.push(k); kesis.push(k);
      }
    }
    if (poli.length >= 3) {
      ctx.beginPath(); poli.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]));
      ctx.closePath();
      ctx.fillStyle = kameraAcik ? "rgba(40,25,10,0.25)" : "rgba(28,40,22,0.92)";
      ctx.fill();
      if (kesis.length >= 2) {
        ctx.beginPath(); ctx.moveTo(kesis[0][0], kesis[0][1]); ctx.lineTo(kesis[1][0], kesis[1][1]);
        ctx.strokeStyle = "rgba(140,220,140,0.85)"; ctx.lineWidth = 2; ctx.stroke();
      }
    }
    // yön harfleri
    const YON = [[0, "K", "#ff5a5a"], [45, "KD", "#cfcfcf"], [90, "D", "#ffd24a"], [135, "GD", "#cfcfcf"],
      [180, "G", "#5ad1ff"], [225, "GB", "#cfcfcf"], [270, "B", "#8dff7a"], [315, "KB", "#cfcfcf"]];
    for (const [az, ad, renk] of YON) {
      const p = izdus(DG.gok.vektor(az, 0));
      if (!ekranda(p, 0)) continue;
      const buyuk = ad.length === 1;
      ctx.beginPath(); ctx.arc(p.x, p.y, buyuk ? 17 : 11, 0, 7);
      ctx.fillStyle = "rgba(0,0,0,0.55)"; ctx.fill();
      ctx.strokeStyle = renk; ctx.lineWidth = 2.5; ctx.stroke();
      yaziCiz(ctx, ad, p.x, p.y + 1, buyuk ? 18 : 11, renk);
    }
  }

  function samanyoluCiz(ctx, guc) {
    for (const s of DG.gok.veri.samanyolu) {
      ctx.fillStyle = `rgba(190,205,255,${0.028 * guc})`;
      ctx.beginPath();
      for (const p of s.polH) {
        let onde = 0;
        for (const v of p) if (v[0] * F[0] + v[1] * F[1] + v[2] * F[2] > 0.03) onde++;
        if (onde < 2) continue;
        p.forEach((v, i) => { const q = izdusZorla(v); i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]); });
        ctx.closePath();
      }
      ctx.fill("evenodd");
    }
  }

  function takimCiz(ctx, ayar) {
    const vurgu = C.secili && C.secili.tur === "takim" ? C.secili.id : null;
    const hedefT = C.hedef && C.hedef.takim;
    for (const k of DG.gok.veri.takim) {
      const goster = ayar.mod === "ogren" ? ayar.butunTakim || k.cocuk : k.cocuk;
      const ozel = k.id === vurgu || k.id === hedefT;
      if (!goster && !ozel) continue;
      ctx.beginPath();
      for (const h of k.hatH) {
        let onceki = null;
        for (const v of h) {
          const p = izdus(v);
          if (p && onceki && Math.abs(p.x - onceki.x) + Math.abs(p.y - onceki.y) < 3 * (C.W + C.H)) {
            ctx.moveTo(onceki.x, onceki.y); ctx.lineTo(p.x, p.y);
          }
          onceki = p;
        }
      }
      ctx.strokeStyle = ozel ? "rgba(255,90,90,0.95)" : ayar.mod === "deniz" ? "rgba(120,190,255,0.75)"
        : "rgba(110,160,230,0.55)";
      ctx.lineWidth = ozel ? 3.5 : ayar.mod === "deniz" ? 2.4 : 1.4;
      ctx.stroke();
      if (ayar.etiket) {
        for (const v of k.etiketH) {
          const p = izdus(v);
          if (!ekranda(p, 0)) continue;
          etiket(k.ad.toLocaleUpperCase("tr"), p.x, p.y, ayar.mod === "deniz" ? 17 : 13,
            ozel ? "#ff8080" : "rgba(160,205,255,0.95)", "center", true, ozel ? 6 : 2);
          C.nesneler.push({ tur: "takim", id: k.id, x: p.x, y: p.y, r: 26, oncelik: 1 });
        }
      }
    }
  }

  function yildizCiz(ctx, ayar) {
    const G = DG.gok, Y = G.veri.yildiz.y, H = G.yildizH;
    const sinir = ayar.kadir;
    const olcek = Math.max(0.8, Math.min(1.6, C.f / 600));
    const gruplar = RENK.map(() => []);
    const parlak = [];
    for (let i = 0; i < Y.length; i++) {
      const s = Y[i];
      if (s[2] > sinir) break;                // parlaklığa göre sıralı
      const v = [H[i * 3], H[i * 3 + 1], H[i * 3 + 2]];
      if (v[2] < -0.02 && !ayar.ufukAlti) continue;
      const p = izdus(v);
      if (!ekranda(p, 5)) continue;
      const r = Math.max(0.55, (6.6 - s[2]) * 0.52) * olcek;
      gruplar[renkSinifi(s[3])].push(p.x, p.y, r);
      if (s[2] < 2.2 || s[7]) {
        parlak.push([p, r, s, i]);
      }
    }
    gruplar.forEach((g, k) => {
      ctx.fillStyle = RENK[k];
      ctx.beginPath();
      for (let j = 0; j < g.length; j += 3) {
        const r = g[j + 2];
        if (r < 1.2) { ctx.rect(g[j] - r, g[j + 1] - r, r * 2, r * 2); continue; }
        ctx.moveTo(g[j] + r, g[j + 1]); ctx.arc(g[j], g[j + 1], r, 0, 6.2832);
      }
      ctx.fill();
    });
    for (const [p, r, s, i] of parlak) {
      if (s[2] < 1.6) {     // parlaklara hale
        const gr = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 4);
        gr.addColorStop(0, "rgba(255,255,255,0.35)"); gr.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(p.x, p.y, r * 4, 0, 7); ctx.fill();
      }
      const adli = !!s[7];
      if (adli && ayar.etiket && (ayar.mod === "ogren" ? s[2] < 2.6 : s[2] < 1.6)) {
        etiket(s[7], p.x + r + 6, p.y, ayar.mod === "deniz" ? 14 : 12, "#fff6c8", "left", false, 3 - s[2] * 0.1);
      }
      C.nesneler.push({ tur: "yildiz", id: i, x: p.x, y: p.y, r: Math.max(16, r * 3), oncelik: adli ? 3 : 2 });
    }
  }

  function derinCiz(ctx, ayar) {
    const unlu = new Set(["M31", "M42", "M45", "M44", "M13", "M8", "M57", "M1"]);
    for (const d of DG.gok.veri.derin) {
      const goster = ayar.mod === "ogren" || unlu.has(d.id);
      if (!goster && !(C.hedef && C.hedef.id === d.id)) continue;
      const p = izdus(d.h);
      if (!ekranda(p)) continue;
      const r = Math.max(5, Math.min(40, (d.boy || 6) / 60 * D * C.f * 0.5));
      ctx.save(); ctx.translate(p.x, p.y);
      if (d.tur === "Gökada") {
        ctx.rotate(-0.6); ctx.scale(1, 0.45);
      }
      const gr = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
      gr.addColorStop(0, "rgba(255,240,220,0.55)"); gr.addColorStop(1, "rgba(255,240,220,0)");
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill();
      ctx.restore();
      ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(6, r * 0.7), 0, 7);
      ctx.strokeStyle = "rgba(255,200,140,0.6)"; ctx.lineWidth = 1.2; ctx.setLineDash([3, 3]); ctx.stroke();
      ctx.setLineDash([]);
      if (ayar.etiket) {
        const ad = d.ad || d.id;
        if (ayar.mod === "ogren" || d.ad) etiket(ayar.mod === "ogren" && d.ad ? `${d.id} ${d.ad}` : ad,
          p.x, p.y + Math.max(12, r * 0.7) + 9, 12, "#ffd2a8", "center", false, d.ad ? 1.5 : 1);
      }
      C.nesneler.push({ tur: "derin", id: d.id, x: p.x, y: p.y, r: Math.max(20, r), oncelik: 4 });
    }
  }

  function ayCiz(ctx, ay, p, r) {
    const gun = DG.gok.gunes;
    // aydınlık kenar yönü: Ay'dan Güneş'e doğru küçük bir adım
    const m = ay.v, s = gun.v;
    const adim = S_norm([m[0] + (s[0] - m[0]) * 0.02, m[1] + (s[1] - m[1]) * 0.02, m[2] + (s[2] - m[2]) * 0.02]);
    const q = izdus(adim);
    const aci = q ? Math.atan2(q.y - p.y, q.x - p.x) : 0;
    const k = ay.evre;   // aydınlık kesir
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(aci);
    ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fillStyle = "#2a2d38"; ctx.fill();
    ctx.beginPath();
    ctx.arc(0, 0, r, -Math.PI / 2, Math.PI / 2, false);
    const a = r * Math.abs(2 * k - 1);
    if (k >= 0.5) ctx.ellipse(0, 0, a, r, 0, Math.PI / 2, 3 * Math.PI / 2, false);
    else ctx.ellipse(0, 0, a, r, 0, Math.PI / 2, -Math.PI / 2, true);
    ctx.fillStyle = "#f6f2df"; ctx.fill();
    ctx.restore();
    ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 7); ctx.strokeStyle = "rgba(255,255,255,0.35)"; ctx.lineWidth = 1;
    ctx.stroke();
  }
  function S_norm(v) { const n = Math.hypot(v[0], v[1], v[2]); return v.map(a => a / n); }

  function gezegenCiz(ctx, ayar) {
    for (const g of DG.gok.gezegenler) {
      if (g.ogren && ayar.mod !== "ogren") continue;
      if (g.alt < -1 && !ayar.ufukAlti) continue;
      const p = izdus(g.v);
      if (!ekranda(p)) continue;
      const r = g.boy * (ayar.mod === "deniz" ? 1.25 : 1);
      if (g.id === "Moon") ayCiz(ctx, g, p, r * 1.4);
      else if (g.id === "Sun") {
        const gr = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 3);
        gr.addColorStop(0, "rgba(255,230,120,0.9)"); gr.addColorStop(1, "rgba(255,200,60,0)");
        ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(p.x, p.y, r * 3, 0, 7); ctx.fill();
        ctx.fillStyle = g.renk; ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 7); ctx.fill();
      } else {
        const gr = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 2.6);
        gr.addColorStop(0, "rgba(255,255,255,0.4)"); gr.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(p.x, p.y, r * 2.6, 0, 7); ctx.fill();
        ctx.fillStyle = g.renk; ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 7); ctx.fill();
        if (g.id === "Saturn") {
          ctx.beginPath(); ctx.ellipse(p.x, p.y, r * 2.1, r * 0.7, -0.35, 0, 7);
          ctx.strokeStyle = "#e9d6a0"; ctx.lineWidth = 2; ctx.stroke();
        }
        if (g.id === "Jupiter") {
          ctx.strokeStyle = "rgba(170,110,70,0.8)"; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.moveTo(p.x - r * 0.9, p.y - r * 0.3); ctx.lineTo(p.x + r * 0.9, p.y - r * 0.3);
          ctx.moveTo(p.x - r * 0.9, p.y + r * 0.3); ctx.lineTo(p.x + r * 0.9, p.y + r * 0.3); ctx.stroke();
        }
      }
      if (ayar.etiket) etiket(g.ad, p.x, p.y - r * (g.id === "Moon" ? 1.4 : 1) - 13,
        ayar.mod === "deniz" ? 17 : 14, g.id === "Sun" ? "#ffd84a" : "#ffffff", "center", true, 5);
      C.nesneler.push({ tur: "gezegen", id: g.id, x: p.x, y: p.y, r: Math.max(26, r * 2.2), oncelik: 5 });
    }
  }

  function hedefCiz(ctx, zaman) {
    const h = C.hedef;
    if (!h || !h.v) return;
    const v = h.v;
    const z = v[0] * F[0] + v[1] * F[1] + v[2] * F[2];
    const x = v[0] * R[0] + v[1] * R[1] + v[2] * R[2];
    const y = v[0] * U[0] + v[1] * U[1] + v[2] * U[2];
    const p = z > 0.01 ? { x: cx + C.f * x / z, y: cy - C.f * y / z } : null;
    const nabiz = 1 + 0.15 * Math.sin(zaman / 180);
    if (p && ekranda(p, -30)) {
      ctx.beginPath(); ctx.arc(p.x, p.y, 34 * nabiz, 0, 7);
      ctx.strokeStyle = "#ff4d4d"; ctx.lineWidth = 4; ctx.stroke();
      return;
    }
    // ekran kenarında ok
    const aci = Math.atan2(-y, x);
    const kx = Math.cos(aci), ky = Math.sin(aci);
    const m = 70;
    const t = Math.min((C.W / 2 - m) / Math.abs(kx || 1e-6), (C.H / 2 - m) / Math.abs(ky || 1e-6));
    const ox = cx + kx * t, oy = cy + ky * t;
    ctx.save(); ctx.translate(ox, oy); ctx.rotate(aci); ctx.scale(nabiz, nabiz);
    ctx.beginPath(); ctx.moveTo(40, 0); ctx.lineTo(-10, -30); ctx.lineTo(-10, -12); ctx.lineTo(-40, -12);
    ctx.lineTo(-40, 12); ctx.lineTo(-10, 12); ctx.lineTo(-10, 30); ctx.closePath();
    ctx.fillStyle = "#ff4d4d"; ctx.fill(); ctx.strokeStyle = "#fff"; ctx.lineWidth = 3; ctx.stroke();
    ctx.restore();
  }

  function nisangahCiz(ctx, renk) {
    ctx.save(); ctx.translate(cx, cy);
    ctx.strokeStyle = renk === "gokkusagi" ? `hsl(${(performance.now() / 10) % 360},90%,65%)` : renk;
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(0, 0, 30, 0, 7); ctx.stroke();
    ctx.beginPath();
    for (const [a, b] of [[[0, -42], [0, -34]], [[0, 34], [0, 42]], [[-42, 0], [-34, 0]], [[34, 0], [42, 0]]]) {
      ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]);
    }
    ctx.stroke(); ctx.restore();
  }

  /* Bir karede her şeyi çiz */
  C.ciz = (ayar, zaman) => {
    const ctx = C.ctx, S = DG.sensor;
    ({ F, R, U } = S);
    cx = C.W / 2; cy = C.H / 2;
    odakHesapla();
    ctx.setTransform(C.dpr, 0, 0, C.dpr, 0, 0);
    ctx.clearRect(0, 0, C.W, C.H);
    C.nesneler = [];
    const kamera = C.kameraAcik;
    if (!kamera) {
      const gunAlt = DG.gok.gunes.alt;
      const gok = gunAlt > 0 ? "#2f6aa8" : gunAlt > -6 ? "#1f3a66" : gunAlt > -12 ? "#121d38" : "#060a17";
      ctx.fillStyle = gok; ctx.fillRect(0, 0, C.W, C.H);
    }
    if (ayar.samanyolu) samanyoluCiz(ctx, kamera ? 0.6 : 1);
    takimCiz(ctx, ayar);
    derinCiz(ctx, ayar);
    yildizCiz(ctx, ayar);
    gezegenCiz(ctx, ayar);
    ufukCiz(ctx, kamera);
    etiketleriYaz(ctx);
    hedefCiz(ctx, zaman);
    // seçili / nişangâhtaki nesne halkası
    C.nisan = C.enYakin(cx, cy, 46);
    for (const n of [C.nisan, C.seciliNokta()]) {
      if (!n) continue;
      ctx.beginPath(); ctx.arc(n.x, n.y, Math.min(n.r, 30) + 4, 0, 7);
      ctx.strokeStyle = "rgba(255,230,90,0.9)"; ctx.lineWidth = 2.5; ctx.stroke();
    }
    nisangahCiz(ctx, ayar.nisanRengi || "#ffffff");
  };

  C.seciliNokta = () => {
    const s = C.secili;
    if (!s) return null;
    return C.nesneler.find(n => n.tur === s.tur && n.id === s.id) || null;
  };

  /* Ekran noktasına en yakın nesne: öncelik + uzaklık */
  C.enYakin = (x, y, yaricap = 34) => {
    let en = null, enPuan = Infinity;
    for (const n of C.nesneler) {
      const d = Math.hypot(n.x - x, n.y - y);
      if (d > Math.max(yaricap, n.tur === "takim" ? 0 : n.r)) continue;
      if (n.tur === "takim" && d > 30) continue;
      const puan = d - n.oncelik * 8;
      if (puan < enPuan) { enPuan = puan; en = n; }
    }
    return en;
  };

  window.DG = window.DG || {};
  window.DG.ciz = C;
})();
