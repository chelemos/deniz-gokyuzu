/* Deniz'in Gökyüzü: Bul oyunu, yıldız ödülleri, koleksiyon, pusula denetimi. */
(function () {
  "use strict";
  const D = Math.PI / 180;
  const O = {};

  // Bul hedefleri. nokta: hedefin gökteki yeri (yıldız HIP / gezegen / derin gök)
  O.HEDEFLER = [
    { key: "gz:Moon", ad: "Ay", gz: "Moon" },
    { key: "gz:Venus", ad: "Venüs", gz: "Venus" },
    { key: "gz:Jupiter", ad: "Jüpiter", gz: "Jupiter" },
    { key: "gz:Saturn", ad: "Satürn", gz: "Saturn" },
    { key: "gz:Mars", ad: "Mars", gz: "Mars" },
    { key: "gz:Mercury", ad: "Merkür", gz: "Mercury" },
    { key: "d:M45", ad: "Ülker", derin: "M45" },
    { key: "y:11767", ad: "Kutup Yıldızı", hip: 11767 },
    { key: "tk:UMa", ad: "Büyük Ayı (Kepçe)", takim: "UMa", hip: 59774 },
    { key: "tk:Ori", ad: "Avcı", takim: "Ori", hip: 26311 },
    { key: "tk:Cas", ad: "Kraliçe (W)", takim: "Cas", hip: 4427 },
    { key: "y:32349", ad: "Sirius (Akyıldız)", hip: 32349 },
    { key: "tk:Cyg", ad: "Kuğu", takim: "Cyg", hip: 100453 },
    { key: "y:91262", ad: "Vega", hip: 91262 },
    { key: "tk:Tau", ad: "Boğa", takim: "Tau", hip: 21421 },
    { key: "tk:Gem", ad: "İkizler", takim: "Gem", hip: 37826 },
    { key: "tk:Leo", ad: "Aslan", takim: "Leo", hip: 49669 },
    { key: "tk:Sco", ad: "Akrep", takim: "Sco", hip: 80763 },
    { key: "y:69673", ad: "Arktürüs", hip: 69673 },
    { key: "y:24608", ad: "Capella", hip: 24608 },
    { key: "y:27989", ad: "Betelgeuse", hip: 27989 },
    { key: "tk:Peg", ad: "Kanatlı At", takim: "Peg", hip: 113963 },
    { key: "tk:Aql", ad: "Kartal", takim: "Aql", hip: 97649 },
    { key: "d:M31", ad: "Andromeda Gökadası", derin: "M31" },
  ];

  /* ---------------- ortak ---------------- */
  O.vektor = h => {
    const G = DG.gok;
    if (h.gz) { const g = G.gezegenler.find(x => x.id === h.gz); return g && g.v; }
    if (h.derin) return G.derinMap.get(h.derin).h;
    if (h.hip != null) { const i = G.hip.get(h.hip); return [G.yildizH[i * 3], G.yildizH[i * 3 + 1], G.yildizH[i * 3 + 2]]; }
    return null;
  };
  O.radec = h => {
    const G = DG.gok;
    if (h.derin) { const d = G.derinMap.get(h.derin); return { ra: d.ra, dec: d.dec }; }
    if (h.hip != null) { const s = G.veri.yildiz.y[G.hip.get(h.hip)]; return { ra: s[0], dec: s[1] }; }
    return null;
  };
  const aci = (a, b) => Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]))) / D;
  O.aci = aci;
  const saat = d => d ? d.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" }) : "";
  O.saat = saat;

  /* ---------------- ikonlar ---------------- */
  O.ikonCiz = (tuval, h) => {
    const ctx = tuval.getContext("2d"), W = tuval.width, H = tuval.height;
    ctx.clearRect(0, 0, W, H);
    const gr = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, W * 0.7);
    gr.addColorStop(0, "#1b2a55"); gr.addColorStop(1, "#070b1c");
    ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H);
    const G = DG.gok, cx = W / 2, cy = H / 2;
    if (h.gz) {
      const g = G.GEZEGEN.find(x => x.id === h.gz);
      const r = W * 0.27;
      if (h.gz === "Moon") {
        ctx.fillStyle = "#2a2d38"; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill();
        const k = G.ay ? G.ay.evre : 0.5, buyuyen = G.ay ? G.ay.evreAci < 180 : true;
        ctx.save(); ctx.translate(cx, cy); if (!buyuyen) ctx.scale(-1, 1);
        ctx.beginPath(); ctx.arc(0, 0, r, -Math.PI / 2, Math.PI / 2, false);
        const a = r * Math.abs(2 * k - 1);
        if (k >= 0.5) ctx.ellipse(0, 0, a, r, 0, Math.PI / 2, 3 * Math.PI / 2, false);
        else ctx.ellipse(0, 0, a, r, 0, Math.PI / 2, -Math.PI / 2, true);
        ctx.fillStyle = "#f6f2df"; ctx.fill(); ctx.restore();
        ctx.strokeStyle = "rgba(255,255,255,0.4)"; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.stroke();
      } else {
        const rr = { Mercury: 0.55, Mars: 0.7, Venus: 0.85 }[h.gz] || 1;
        ctx.fillStyle = g.renk; ctx.beginPath(); ctx.arc(cx, cy, r * rr, 0, 7); ctx.fill();
        if (h.gz === "Saturn") {
          ctx.strokeStyle = "#e9d6a0"; ctx.lineWidth = W * 0.035;
          ctx.beginPath(); ctx.ellipse(cx, cy, r * 1.75, r * 0.5, -0.35, 0, 7); ctx.stroke();
        }
        if (h.gz === "Jupiter") {
          ctx.strokeStyle = "rgba(160,100,60,0.85)"; ctx.lineWidth = W * 0.04;
          for (const k of [-0.35, 0.3]) {
            ctx.beginPath(); ctx.moveTo(cx - r * 0.92, cy + r * k); ctx.lineTo(cx + r * 0.92, cy + r * k); ctx.stroke();
          }
          ctx.fillStyle = "#c0533a"; ctx.beginPath(); ctx.ellipse(cx + r * 0.35, cy + r * 0.05, r * 0.2, r * 0.12, 0, 0, 7);
          ctx.fill();
        }
        if (h.gz === "Mars") {
          ctx.fillStyle = "rgba(255,255,255,0.8)"; ctx.beginPath(); ctx.arc(cx, cy - r * 0.62, r * 0.13, 0, 7); ctx.fill();
        }
      }
      return;
    }
    if (h.derin === "M45") {
      const pts = [[0, 0], [-0.25, -0.18], [0.22, -0.1], [-0.1, 0.24], [0.3, 0.22], [-0.38, 0.08], [0.05, -0.36]];
      for (const [x, y] of pts) {
        const g2 = ctx.createRadialGradient(cx + x * W * 0.7, cy + y * W * 0.7, 0, cx + x * W * 0.7, cy + y * W * 0.7, W * 0.09);
        g2.addColorStop(0, "rgba(200,220,255,1)"); g2.addColorStop(1, "rgba(150,180,255,0)");
        ctx.fillStyle = g2; ctx.beginPath(); ctx.arc(cx + x * W * 0.7, cy + y * W * 0.7, W * 0.09, 0, 7); ctx.fill();
      }
      return;
    }
    if (h.derin) {
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(-0.6); ctx.scale(1, 0.38);
      const g2 = ctx.createRadialGradient(0, 0, 0, 0, 0, W * 0.42);
      g2.addColorStop(0, "rgba(255,245,225,1)"); g2.addColorStop(0.25, "rgba(255,225,190,0.6)");
      g2.addColorStop(1, "rgba(255,220,190,0)");
      ctx.fillStyle = g2; ctx.beginPath(); ctx.arc(0, 0, W * 0.42, 0, 7); ctx.fill(); ctx.restore();
      return;
    }
    if (h.takim) {
      const k = G.takimMap.get(h.takim);
      // takımyıldız merkezinde yerel teğet düzlem izdüşümü
      let m = [0, 0, 0]; let n = 0;
      for (const hat of k.hatJ) for (const p of hat) { m[0] += p[0]; m[1] += p[1]; m[2] += p[2]; n++; }
      const mn = Math.hypot(m[0], m[1], m[2]); m = m.map(a => a / mn);
      const dogu = DG.sensor.normal(DG.sensor.capraz([0, 0, 1], m)), kuzey = DG.sensor.capraz(m, dogu);
      const nokta = p => { const z = p[0] * m[0] + p[1] * m[1] + p[2] * m[2];
        return [-(p[0] * dogu[0] + p[1] * dogu[1] + p[2] * dogu[2]) / z, (p[0] * kuzey[0] + p[1] * kuzey[1] + p[2] * kuzey[2]) / z]; };
      const hatlar = k.hatJ.map(hat => hat.map(nokta));
      let minx = 1e9, maxx = -1e9, miny = 1e9, maxy = -1e9;
      for (const hat of hatlar) for (const [x, y] of hat) { minx = Math.min(minx, x); maxx = Math.max(maxx, x); miny = Math.min(miny, y); maxy = Math.max(maxy, y); }
      const olc = (W * 0.78) / Math.max(maxx - minx, maxy - miny, 1e-6);
      const ox = cx - (minx + maxx) / 2 * olc, oy = cy + (miny + maxy) / 2 * olc;
      ctx.strokeStyle = "rgba(130,200,255,0.9)"; ctx.lineWidth = W * 0.025; ctx.lineCap = "round";
      for (const hat of hatlar) {
        ctx.beginPath(); hat.forEach(([x, y], i) => i ? ctx.lineTo(ox + x * olc, oy - y * olc) : ctx.moveTo(ox + x * olc, oy - y * olc));
        ctx.stroke();
      }
      ctx.fillStyle = "#fff";
      for (const hat of hatlar) for (const [x, y] of hat) { ctx.beginPath(); ctx.arc(ox + x * olc, oy - y * olc, W * 0.03, 0, 7); ctx.fill(); }
      return;
    }
    if (h.hip != null) {
      const s = G.veri.yildiz.y[G.hip.get(h.hip)];
      const renk = DG.ciz.yildizRengi(s[3]);
      const g2 = ctx.createRadialGradient(cx, cy, 0, cx, cy, W * 0.4);
      g2.addColorStop(0, "#ffffff"); g2.addColorStop(0.15, renk); g2.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g2; ctx.beginPath(); ctx.arc(cx, cy, W * 0.4, 0, 7); ctx.fill();
      ctx.strokeStyle = renk; ctx.lineWidth = W * 0.02;
      ctx.beginPath(); ctx.moveTo(cx - W * 0.4, cy); ctx.lineTo(cx + W * 0.4, cy); ctx.moveTo(cx, cy - W * 0.4);
      ctx.lineTo(cx, cy + W * 0.4); ctx.stroke();
    }
  };

  /* ---------------- oyun durumu ---------------- */
  O.durum = { yildiz: 0, bulunan: {} };
  O.ODUL = [[0, "#ffffff"], [5, "#ffe04d"], [10, "#6dff8a"], [20, "#ff7ad9"], [30, "gokkusagi"]];

  /* ---------------- Bul ---------------- */
  O.aktif = null;   // {h, basla, sonIpucu, sonBip, yakinZaman}
  O.bulBaslat = h => {
    O.aktif = { h, basla: performance.now(), sonIpucu: 0, sonBip: 0, yakinZaman: 0 };
    DG.ciz.hedef = { id: h.derin || h.gz || h.key, takim: h.takim, v: O.vektor(h) };
    const v = O.vektor(h);
    const { alt } = DG.gok.azAlt(v);
    if (alt < 0) {
      DG.ses.konus(`${h.ad} şimdi ufkun altında, uyuyor. Okla yerini gösteriyorum ama göremeyiz.`);
    } else {
      DG.ses.konus(`Hadi bulalım: ${h.ad}! Kırmızı oku takip et.`);
    }
  };
  O.bulBitir = () => { O.aktif = null; DG.ciz.hedef = null; };

  O.kare = t => {
    const a = O.aktif;
    if (!a) return;
    const v = O.vektor(a.h);
    DG.ciz.hedef.v = v;
    const S = DG.sensor;
    const uzak = aci(S.F, v);
    // bip: yaklaştıkça hızlanır
    const aralik = 180 + Math.min(uzak, 120) / 120 * 1100;
    if (t - a.sonBip > aralik) { DG.ses.bip(500 + Math.max(0, 90 - uzak) * 8, 0.06); a.sonBip = t; }
    // sesli ipucu
    if (uzak > 12 && t - a.sonIpucu > 6000 && t - a.basla > 3500) {
      const x = v[0] * S.R[0] + v[1] * S.R[1] + v[2] * S.R[2];
      const y = v[0] * S.U[0] + v[1] * S.U[1] + v[2] * S.U[2];
      const z = v[0] * S.F[0] + v[1] * S.F[1] + v[2] * S.F[2];
      let ipucu;
      if (z < -0.2) ipucu = "Arkana dön.";
      else if (Math.abs(x) > Math.abs(y)) ipucu = x > 0 ? "Biraz sağa çevir." : "Biraz sola çevir.";
      else ipucu = y > 0 ? "Biraz yukarı kaldır." : "Biraz aşağı indir.";
      DG.ses.konus(ipucu); a.sonIpucu = t;
    }
    // bulundu mu: nişangâhta 0,7 sn
    if (uzak < 5.5 && DG.gok.azAlt(v).alt > -1) {
      if (!a.yakinZaman) a.yakinZaman = t;
      if (t - a.yakinZaman > 700) O.bulundu(a.h);
    } else a.yakinZaman = 0;
  };

  O.bulundu = h => {
    O.bulBitir();
    const dur = document.querySelector("#bulDur"); if (dur) dur.classList.remove("acik");
    const ilk = !O.durum.bulunan[h.key];
    O.durum.bulunan[h.key] = (O.durum.bulunan[h.key] || 0) + 1;
    O.durum.yildiz += 1;
    DG.ana.oyunKaydet();
    DG.ses.fanfar();
    DG.ana.kutla();
    const odul = O.ODUL.find(o => o[0] === O.durum.yildiz);
    const hik = DG.hikaye[h.key];
    let metin = `Buldun! Aferin! ${ilk ? "Koleksiyonuna yeni bir resim eklendi. " : "Bir yıldız daha kazandın. "}`;
    if (odul && odul[0] > 0) metin += "Yeni bir nişangâh rengi kazandın! ";
    if (hik) metin += hik.c;
    DG.ses.konus(metin);
    DG.ana.bilgiGoster({ tur: "hedef", h }, true);
  };

  /* ---------------- Pusula denetimi ---------------- */
  O.test = null;
  O.testSonuc = { durum: "bilinmiyor", hata: null, zaman: 0 };

  const azFark = (a, b) => ((a - b + 540) % 360) - 180;

  O.testAdim = async (adim, ui) => {
    const S = DG.sensor;
    if (adim === "sensor") {
      if (S.kaynak === "elle" || !S.olayVar) return { renk: "kirmizi", metin: "Bu cihazda yön sensörü bulunamadı. Parmakla sürükleyerek bakabilirsin.", ses: "Bu cihazda pusula bulunamadı." };
      if (!S.mutlak) return { renk: "kirmizi", metin: "Yön sensörü var ama kuzeyi bilmiyor (pusula yok ya da izin verilmedi).", ses: "Pusula kuzeyi bulamıyor." };
      let ek = "";
      if (S.kaynak === "ios" && S.iosDogruluk != null) ek = ` iPad'in bildirdiği doğruluk: ±${Math.round(S.iosDogruluk)}°.`;
      const kotu = S.kaynak === "ios" && S.iosDogruluk > 20;
      return { renk: kotu ? "sari" : "yesil", metin: "Pusula çalışıyor." + ek, ses: "Pusula çalışıyor." };
    }
    if (adim === "titreme") {
      DG.ses.konus("Telefonu karşıya doğru tut ve üç saniye hiç kıpırdatma.");
      await bekle(2200);
      const olcum = [];
      const bas = performance.now();
      while (performance.now() - bas < 3000) {
        const { az, alt } = S.hamAzAlt();
        if (Math.abs(alt) < 70) olcum.push(az);
        ui && ui(Math.round((performance.now() - bas) / 30));
        await bekle(50);
      }
      if (olcum.length < 10) return { renk: "sari", metin: "Telefonu daha dik, karşıya doğru tutman gerekiyor.", ses: "Telefonu karşıya doğru tut." };
      const ort = olcum[0];
      const farklar = olcum.map(a => azFark(a, ort));
      const oynama = Math.max(...farklar) - Math.min(...farklar);
      const renk = oynama <= 3 ? "yesil" : oynama <= 8 ? "sari" : "kirmizi";
      return { renk, deger: oynama, metin: `Yön ${oynama.toFixed(1)}° oynadı. ${renk === "yesil" ? "Çok iyi." : "Pusula titriyor."}`,
        ses: renk === "yesil" ? "Çok iyi, pusula sakin." : "Pusula biraz titriyor." };
    }
    if (adim === "tur") {
      if (S.jiroHiz == null) return { renk: "sari", metin: "Bu cihaz jiroskop bilgisi vermiyor; tam tur testi atlandı.", ses: "Bu testi atlıyoruz." };
      DG.ses.konus("Telefonu karşıya doğru tut ve yavaşça kendi etrafında bir tam tur dön.");
      await bekle(2500);
      let jiro = 0, pusula = 0, sicrama = 0;
      let onceki = S.hamAzAlt().az, oncekiZ = performance.now();
      const bas = performance.now();
      while (performance.now() - bas < 45000 && Math.abs(jiro) < 340) {
        await bekle(40);
        const simdi = performance.now(), dt = (simdi - oncekiZ) / 1000; oncekiZ = simdi;
        jiro += S.jiroHiz * dt;
        const az = S.hamAzAlt().az;
        const d = azFark(az, onceki); onceki = az;
        pusula += d;
        if (Math.abs(d) > 25 && Math.abs(S.jiroHiz * dt) < 8) sicrama++;
        ui && ui(Math.min(100, Math.abs(jiro) / 3.4));
      }
      if (Math.abs(jiro) < 300) return { renk: "sari", metin: "Tur tamamlanmadı.", ses: "Tur tamamlanmadı, istersen tekrar deneriz." };
      const fark = Math.abs(Math.abs(pusula) - Math.abs(jiro));
      const renk = sicrama > 0 || fark > 25 ? "kirmizi" : fark > 10 ? "sari" : "yesil";
      return { renk, deger: fark, metin: `Jiroskop ${Math.abs(jiro).toFixed(0)}°, pusula ${Math.abs(pusula).toFixed(0)}° saydı (fark ${fark.toFixed(0)}°${sicrama ? `, ${sicrama} sıçrama` : ""}).`,
        ses: renk === "yesil" ? "Harika, pusula doğru sayıyor." : "Pusula şaşıyor olabilir." };
    }
    return null;
  };

  /* Gökyüzüyle hizalama: hedefi ortadaki halkaya getirip "tamam" denince çağrılır */
  O.hizala = h => {
    const S = DG.sensor;
    const v = O.vektor(h);
    const gercek = DG.gok.azAlt(v);
    const olculen = S.hamAzAlt();
    const fark = azFark(olculen.az, gercek.az);      // pusula hatası (yön)
    const yukseklikFark = olculen.alt - gercek.alt;
    const toplam = Math.hypot(fark * Math.cos(gercek.alt * D), yukseklikFark);
    const renk = Math.abs(fark) <= 5 ? "yesil" : Math.abs(fark) <= 15 ? "sari" : "kirmizi";
    return { fark, yukseklikFark, toplam, renk };
  };

  /* Hizalama için uygun hedefler: Ay, parlak gezegenler, parlak yıldızlar (Güneş asla) */
  O.hizalamaHedefleri = () => {
    const G = DG.gok, liste = [];
    for (const g of G.gezegenler) {
      if (g.id === "Sun" || g.ogren) continue;
      if (g.alt > 8 && (g.kadir < 1.5 || g.id === "Moon")) liste.push({ key: "gz:" + g.id, ad: g.ad, gz: g.id, parlak: g.kadir });
    }
    const Y = G.veri.yildiz.y;
    for (let i = 0; i < Y.length && Y[i][2] < 1.3; i++) {
      const v = [G.yildizH[i * 3], G.yildizH[i * 3 + 1], G.yildizH[i * 3 + 2]];
      if (DG.gok.azAlt(v).alt > 12 && Y[i][7]) liste.push({ key: "y:" + Y[i][8], ad: Y[i][7], hip: Y[i][8], parlak: Y[i][2] });
    }
    return liste.sort((a, b) => a.parlak - b.parlak).slice(0, 6);
  };

  function bekle(ms) { return new Promise(r => setTimeout(r, ms)); }

  window.DG = window.DG || {};
  window.DG.oyun = O;
})();
