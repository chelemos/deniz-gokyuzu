/* Deniz'in Gökyüzü: uygulama, arayüz, ses, kamera, konum. */
(function () {
  "use strict";
  const SURUM = "0.1.0";
  const D = Math.PI / 180;
  const $ = s => document.querySelector(s);
  const G = DG.gok, S = DG.sensor, C = DG.ciz, O = DG.oyun;

  /* ---------------- kalıcı kayıt ---------------- */
  const bellek = {};
  const kayit = {
    al(k, v) { try { const x = localStorage.getItem(k); return x ? JSON.parse(x) : v; } catch (e) { return k in bellek ? bellek[k] : v; } },
    yaz(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { bellek[k] = v; } },
  };
  const VARSAYILAN = { mod: "deniz", kamera: true, kirmizi: false, etiket: true, samanyolu: true, butunTakim: true,
    kadirDeniz: 5.5, kadirOgren: 6.5, kameraGorus: 68, duzeltme: 0, duzeltmeZaman: 0, nisanRengi: "#ffffff",
    ses: true, yer: null, ufukAlti: false };
  const ayar = Object.assign({}, VARSAYILAN, kayit.al("dg-ayar", {}));
  const ayarKaydet = () => kayit.yaz("dg-ayar", ayar);
  O.durum = Object.assign({ yildiz: 0, bulunan: {} }, kayit.al("dg-oyun", {}));
  const oyunKaydet = () => kayit.yaz("dg-oyun", O.durum);

  // pusula düzeltmesi o gece için geçerli (12 saat)
  if (Date.now() - ayar.duzeltmeZaman > 12 * 3600e3) ayar.duzeltme = 0;
  S.duzeltme = ayar.duzeltme;
  C.kameraGorus = ayar.kameraGorus;
  if (ayar.yer) G.yer = ayar.yer;

  /* ---------------- ses ---------------- */
  const ses = { ctx: null, tr: null };
  function sesSec() {
    const sesler = window.speechSynthesis ? speechSynthesis.getVoices() : [];
    ses.tr = sesler.find(v => /^tr/i.test(v.lang) && /yelda|emel|filiz|google/i.test(v.name)) ||
      sesler.find(v => /^tr/i.test(v.lang)) || null;
  }
  if (window.speechSynthesis) { sesSec(); speechSynthesis.onvoiceschanged = sesSec; }
  ses.konus = metin => {
    if (!ayar.ses || !window.speechSynthesis || !metin) return;
    speechSynthesis.cancel();
    setTimeout(() => {
      const u = new SpeechSynthesisUtterance(metin);
      u.lang = "tr-TR"; if (ses.tr) u.voice = ses.tr; u.rate = 0.95; u.pitch = 1.05;
      speechSynthesis.speak(u);
    }, 60);
  };
  ses.sus = () => window.speechSynthesis && speechSynthesis.cancel();
  ses.kilitAc = () => {
    try {
      ses.ctx = ses.ctx || new (window.AudioContext || window.webkitAudioContext)();
      ses.ctx.resume();
    } catch (e) { /* ses yok */ }
    if (window.speechSynthesis) { const u = new SpeechSynthesisUtterance(" "); u.volume = 0; speechSynthesis.speak(u); }
  };
  ses.bip = (frekans, sure, tur = "sine", gecikme = 0, guc = 0.12) => {
    if (!ayar.ses || !ses.ctx) return;
    const c = ses.ctx, o = c.createOscillator(), g = c.createGain(), t = c.currentTime + gecikme;
    o.type = tur; o.frequency.value = frekans;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(guc, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + sure);
    o.connect(g).connect(c.destination); o.start(t); o.stop(t + sure + 0.02);
  };
  ses.fanfar = () => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => ses.bip(f, 0.22, "triangle", i * 0.11, 0.18));
  DG.ses = ses;

  /* ---------------- adlandırma ---------------- */
  const YUNAN = { Alp: "Alfa", Bet: "Beta", Gam: "Gama", Del: "Delta", Eps: "Epsilon", Zet: "Zeta", Eta: "Eta",
    The: "Teta", Iot: "Yota", Kap: "Kappa", Lam: "Lambda", Mu: "Mü", Nu: "Nü", Xi: "Ksi", Omi: "Omikron", Pi: "Pi",
    Rho: "Ro", Sig: "Sigma", Tau: "Tau", Ups: "Üpsilon", Phi: "Fi", Chi: "Ki", Psi: "Psi", Ome: "Omega" };
  function katalogAdi(s) {
    const bf = s[6], con = G.takimMap.get(s[5]);
    const tak = con ? con.ad : s[5];
    const m = bf && bf.match(/^(\d*)([A-Z][a-z]{1,2})?(\d?)\s*([A-Za-z]{3})$/);
    if (m && m[2] && YUNAN[m[2]]) return `${YUNAN[m[2]]}${m[3] ? "-" + m[3] : ""} ${tak}`;
    if (m && m[1]) return `${m[1]} ${tak}`;
    return s[8] ? `HIP ${s[8]}` : "Yıldız";
  }
  const renkAdi = bv => bv < 0 ? "mavi" : bv < 0.3 ? "mavimsi beyaz" : bv < 0.6 ? "beyaz" : bv < 0.9 ? "sarımsı"
    : bv < 1.3 ? "turuncu" : "kırmızımsı turuncu";
  const sayi = (x, b = 0) => x.toLocaleString("tr-TR", { maximumFractionDigits: b, minimumFractionDigits: b });
  function konumMetni(v) {
    const { az, alt } = G.azAlt(v);
    if (alt < 0) return `Şu an ufkun altında (${G.yonAdi(az)} yönünde).`;
    const yumruk = Math.max(1, Math.round(alt / 10));
    return `${G.yonAdi(az).replace(/^./, c => c.toLocaleUpperCase("tr"))} yönünde, ufuktan ${sayi(alt)}° yukarıda (yaklaşık ${yumruk} yumruk).`;
  }

  /* Seçilen nesnenin bilgisi: {key, baslik, cocuk, bilgi, detay[], v} */
  function bilgiTopla(sec) {
    if (sec.tur === "hedef") {
      const h = sec.h;
      if (h.gz) return bilgiTopla({ tur: "gezegen", id: h.gz });
      if (h.derin) return bilgiTopla({ tur: "derin", id: h.derin });
      if (h.takim) return bilgiTopla({ tur: "takim", id: h.takim });
      return bilgiTopla({ tur: "yildiz", id: G.hip.get(h.hip) });
    }
    if (sec.tur === "gezegen") {
      const g = G.gezegenler.find(x => x.id === sec.id), hk = DG.hikaye["gz:" + g.id] || {};
      const detay = [konumMetni(g.v)];
      if (g.kadir != null) detay.push(`Parlaklık: ${sayi(g.kadir, 1)} kadir`);
      detay.push(g.id === "Moon" ? `Uzaklık: ${sayi(g.uzaklikKm)} km` : `Uzaklık: ${sayi(g.uzaklikKm / 1e6)} milyon km`);
      if (g.id === "Moon") detay.push(`Aydınlık kısmı: %${sayi(g.evre * 100)}`);
      try {
        const db = G.dogusBatis(g);
        detay.push(`Doğuş: ${O.saat(db.dogus)}  ·  Batış: ${O.saat(db.batis)}`);
      } catch (e) { /* kutup çevresi vb. */ }
      return { key: "gz:" + g.id, baslik: g.ad, cocuk: hk.c || `Bu ${g.ad}.`, bilgi: hk.b, detay, v: g.v };
    }
    if (sec.tur === "yildiz") {
      const s = G.veri.yildiz.y[sec.id], hk = DG.hikaye["y:" + s[8]] || {};
      const v = [G.yildizH[sec.id * 3], G.yildizH[sec.id * 3 + 1], G.yildizH[sec.id * 3 + 2]];
      const kat = katalogAdi(s);
      const baslik = s[7] || kat;
      let cocuk = hk.c;
      if (!cocuk) {
        cocuk = `Bu bir yıldız${s[7] ? ", adı " + s[7] : ""}. Rengi ${renkAdi(s[3])}.`;
        if (s[4]) cocuk += ` O kadar uzakta ki ışığı bize ${sayi(s[4])} yılda ulaştı.`;
      }
      const con = G.takimMap.get(s[5]);
      const detay = [konumMetni(v), `Parlaklık: ${sayi(s[2], 2)} kadir · Rengi: ${renkAdi(s[3])}`];
      if (s[4]) detay.push(`Uzaklık: yaklaşık ${sayi(s[4])} ışık yılı (ışığı ${sayi(2026 - s[4] > 0 ? 2026 - s[4] : 0)}${2026 - s[4] > 0 ? " yılında" : ""} yola çıktı)`.replace(" (ışığı 0)", ""));
      detay.push(`Katalog: ${kat}${con ? " · " + con.ad + " takımyıldızı" : ""}${s[8] ? " · HIP " + s[8] : ""}`);
      return { key: "y:" + s[8], baslik, cocuk, bilgi: hk.b, detay, v };
    }
    if (sec.tur === "takim") {
      const k = G.takimMap.get(sec.id), hk = DG.hikaye["tk:" + k.id] || {};
      const v = k.etiketH[0];
      return { key: "tk:" + k.id, baslik: k.ad, cocuk: hk.c || `Bu ${k.ad} takımyıldızı. Yıldızlarını çizgilerle birleştirince bir resim çıkıyor.`,
        bilgi: hk.b, detay: [`Latince adı: ${k.la}`, konumMetni(v)], v };
    }
    if (sec.tur === "derin") {
      const d = G.derinMap.get(sec.id), hk = DG.hikaye["d:" + d.id] || {};
      const con = G.takimMap.get(d.con);
      const detay = [konumMetni(d.h), `${d.tur} · ${d.id}${d.ngc && d.ngc !== d.id ? " · " + d.ngc.replace(/^NGC0*/, "NGC ").replace(/^IC0*/, "IC ") : ""}`];
      if (d.kadir != null) detay.push(`Parlaklık: ${sayi(d.kadir, 1)} kadir${d.boy ? ` · Boyutu: ${sayi(d.boy)} yay dakikası` : ""}`);
      if (con) detay.push(`${con.ad} takımyıldızında`);
      return { key: "d:" + d.id, baslik: d.ad || d.id, cocuk: hk.c || `Bu bir ${d.tur.toLocaleLowerCase("tr")}. Teleskopla daha iyi görülür.`,
        bilgi: hk.b, detay, v: d.h };
    }
    return null;
  }

  /* ---------------- bilgi balonu ---------------- */
  let sonBilgi = null;
  function bilgiGoster(sec, sessiz) {
    const b = bilgiTopla(sec);
    if (!b) return;
    sonBilgi = b;
    C.secili = sec.tur === "hedef" ? null : sec;
    const el = $("#balon");
    el.querySelector(".baslik").textContent = b.baslik;
    const govde = el.querySelector(".govde");
    govde.innerHTML = "";
    const p = document.createElement("p"); p.textContent = b.cocuk; govde.appendChild(p);
    if (ayar.mod === "ogren") {
      if (b.bilgi) { const q = document.createElement("p"); q.className = "bilgi"; q.textContent = b.bilgi; govde.appendChild(q); }
      const ul = document.createElement("ul");
      for (const d of b.detay) { const li = document.createElement("li"); li.textContent = d; ul.appendChild(li); }
      govde.appendChild(ul);
    }
    el.classList.add("acik");
    if (!sessiz && ayar.mod === "deniz") ses.konus(b.cocuk);
  }
  function bilgiKapat() { $("#balon").classList.remove("acik"); C.secili = null; ses.sus(); }

  /* ---------------- kutlama ---------------- */
  function kutla() {
    const k = $("#kutlama");
    for (let i = 0; i < 36; i++) {
      const s = document.createElement("span");
      s.textContent = ["⭐", "🌟", "✨"][i % 3];
      s.style.left = (10 + Math.random() * 80) + "vw";
      s.style.animationDelay = (Math.random() * 0.5) + "s";
      s.style.fontSize = (24 + Math.random() * 30) + "px";
      k.appendChild(s);
      setTimeout(() => s.remove(), 2600);
    }
    yildizSayaci();
  }
  function yildizSayaci() { $("#yildizSayi").textContent = O.durum.yildiz; }

  /* ---------------- paneller ---------------- */
  function panelAc(baslik, icerikKur) {
    const p = $("#panel");
    p.querySelector(".pbaslik").textContent = baslik;
    const ic = p.querySelector(".picerik"); ic.innerHTML = "";
    icerikKur(ic);
    p.classList.add("acik");
  }
  function panelKapat() { $("#panel").classList.remove("acik"); }

  function karo(h, tikla, soluk, rozet) {
    const d = document.createElement("button");
    d.className = "karo" + (soluk ? " soluk" : "");
    const cv = document.createElement("canvas"); cv.width = 160; cv.height = 160;
    O.ikonCiz(cv, h);
    d.appendChild(cv);
    const ad = document.createElement("div"); ad.className = "kad"; ad.textContent = h.ad; d.appendChild(ad);
    if (rozet) { const r = document.createElement("div"); r.className = "rozet"; r.textContent = rozet; d.appendChild(r); }
    d.onclick = tikla;
    return d;
  }

  function bulPaneli() {
    panelAc("Ne bulalım?", ic => {
      const izgara = document.createElement("div"); izgara.className = "izgara";
      const liste = O.HEDEFLER.map(h => ({ h, alt: G.azAlt(O.vektor(h)).alt }))
        .sort((a, b) => (b.alt > 3) - (a.alt > 3));
      for (const { h, alt } of liste) {
        const gorunur = alt > 3;
        izgara.appendChild(karo(h, () => {
          if (!gorunur) {
            let m = `${h.ad} şimdi ufkun altında, uyuyor.`;
            try {
              const rd = h.gz ? { id: h.gz } : Object.assign({ id: "x" }, O.radec(h));
              const db = G.dogusBatis(rd);
              if (db.dogus) m += ` Saat ${O.saat(db.dogus)}'de doğacak.`;
            } catch (e) { /* */ }
            ses.konus(m);
            return;
          }
          panelKapat(); bilgiKapat(); O.bulBaslat(h); $("#bulDur").classList.add("acik");
        }, !gorunur, gorunur ? "" : "💤"));
      }
      ic.appendChild(izgara);
    });
    ses.konus("Ne bulalım? Bir resme dokun.");
  }

  function koleksiyonPaneli() {
    panelAc("Yıldızlarım", ic => {
      const ust = document.createElement("div"); ust.className = "kolust";
      ust.innerHTML = `<span class="buyukyildiz">⭐</span><span class="kolsayi">${O.durum.yildiz}</span>`;
      ic.appendChild(ust);
      const renkler = document.createElement("div"); renkler.className = "renkler";
      for (const [gerek, renk] of O.ODUL) {
        const b = document.createElement("button");
        const acik = O.durum.yildiz >= gerek;
        b.className = "renk" + (ayar.nisanRengi === renk ? " secili" : "") + (acik ? "" : " kilitli");
        b.style.background = renk === "gokkusagi" ? "conic-gradient(red,orange,yellow,lime,cyan,blue,magenta,red)" : renk;
        b.textContent = acik ? "" : `🔒${gerek}`;
        b.onclick = () => {
          if (!acik) { ses.konus(`Bu renk için ${gerek} yıldız gerekiyor.`); return; }
          ayar.nisanRengi = renk; ayarKaydet(); koleksiyonPaneli();
        };
        renkler.appendChild(b);
      }
      ic.appendChild(renkler);
      const izgara = document.createElement("div"); izgara.className = "izgara";
      for (const h of O.HEDEFLER) {
        const n = O.durum.bulunan[h.key];
        izgara.appendChild(karo(h, () => {
          const hk = DG.hikaye[h.key];
          ses.konus(n ? (hk ? hk.c : h.ad) : "Bunu henüz bulmadın. Bul düğmesiyle arayabilirsin.");
        }, !n, n ? `×${n}` : ""));
      }
      ic.appendChild(izgara);
    });
    ses.konus(`${O.durum.yildiz} yıldızın var!`);
  }

  /* ---------------- pusula denetimi ---------------- */
  const YUZ = { yesil: "😊", sari: "😐", kirmizi: "☹️", bilinmiyor: "❔" };
  function pusulaDurum(renk) {
    O.testSonuc.durum = renk;
    const b = $("#pusulaBtn");
    b.dataset.durum = renk;
  }
  let hizalamalar = [];
  function pusulaPaneli() {
    panelAc("Pusula denetimi", ic => {
      ic.innerHTML = `
        <div class="adimlar">
          <div class="adim" data-a="sensor"><span class="yuz">❔</span><div><b>1. Pusula var mı?</b><small></small></div></div>
          <div class="adim" data-a="titreme"><span class="yuz">❔</span><div><b>2. Titreme testi</b><small>Telefonu 3 saniye sabit tut.</small></div></div>
          <div class="adim" data-a="tur"><span class="yuz">❔</span><div><b>3. Tam tur testi</b><small>Yavaşça kendi etrafında bir tur dön.</small></div></div>
          <div class="adim" data-a="gok"><span class="yuz">❔</span><div><b>4. Gökyüzüyle test</b><small>Parlak bir cismi ortadaki halkaya getir.</small></div></div>
        </div>
        <div class="ilerleme"><div></div></div>
        <div class="dugmeler"><button class="buyuk" id="testBasla">▶️ Başla</button>
        <button class="buyuk ikinci" id="testGok">✨ Sadece gökyüzüyle test</button>
        <button class="buyuk ikinci" id="sekizBtn">∞ 8 çiz</button></div>
        <p class="not">Şu anki düzeltme: <b id="duzDeger">${sayi(S.duzeltme, 1)}°</b>
          <button class="kucuk" id="duzSifir">sıfırla</button></p>`;
      const adimYaz = (a, r) => {
        const el = ic.querySelector(`.adim[data-a="${a}"]`);
        el.querySelector(".yuz").textContent = YUZ[r.renk];
        el.querySelector("small").textContent = r.metin;
        el.dataset.renk = r.renk;
      };
      const cubuk = ic.querySelector(".ilerleme div");
      ic.querySelector("#testBasla").onclick = async () => {
        ic.querySelectorAll("button").forEach(b => b.disabled = true);
        const sonuc = [];
        for (const a of ["sensor", "titreme", "tur"]) {
          ic.querySelector(`.adim[data-a="${a}"]`).classList.add("calisiyor");
          const r = await O.testAdim(a, y => cubuk.style.width = y + "%");
          ic.querySelector(`.adim[data-a="${a}"]`).classList.remove("calisiyor");
          cubuk.style.width = "0";
          adimYaz(a, r); sonuc.push(r.renk);
          ses.konus(r.ses);
          if (a === "sensor" && r.renk === "kirmizi") break;
          await new Promise(z => setTimeout(z, 1800));
        }
        ic.querySelectorAll("button").forEach(b => b.disabled = false);
        const kotu = sonuc.includes("kirmizi") ? "kirmizi" : sonuc.includes("sari") ? "sari" : "yesil";
        pusulaDurum(kotu);
        if (kotu === "kirmizi") sekizGoster();
        else setTimeout(() => hizalamaSec(), 1500);
      };
      ic.querySelector("#testGok").onclick = () => hizalamaSec();
      ic.querySelector("#sekizBtn").onclick = () => sekizGoster();
      ic.querySelector("#duzSifir").onclick = () => {
        S.duzeltme = 0; ayar.duzeltme = 0; ayarKaydet(); hizalamalar = [];
        ic.querySelector("#duzDeger").textContent = "0°"; ses.konus("Düzeltme sıfırlandı.");
      };
    });
  }

  function hizalamaSec() {
    const liste = O.hizalamaHedefleri();
    if (!liste.length) {
      ses.konus("Şu an gökyüzünde hizalama için yeterince parlak bir şey yok.");
      panelAc("Gökyüzüyle test", ic => { ic.innerHTML = `<p class="not">Şu an ufkun yeterince üstünde parlak bir cisim (Ay, parlak gezegen ya da çok parlak yıldız) yok. Hava kararınca tekrar dene.</p>`; });
      return;
    }
    panelAc("Hangisine bakalım?", ic => {
      const p = document.createElement("p"); p.className = "not";
      p.textContent = "Gökyüzünde gördüğün parlak bir cismi seç. Sonra telefonu ona doğrult, cismi ortadaki halkaya getir ve ✔ düğmesine bas.";
      ic.appendChild(p);
      const izgara = document.createElement("div"); izgara.className = "izgara";
      for (const h of liste) izgara.appendChild(karo(h, () => { panelKapat(); hizalamaBaslat(h); }));
      ic.appendChild(izgara);
    });
    ses.konus("Gökyüzünde gördüğün parlak bir cismi seç.");
  }

  let hizalanan = null;
  function hizalamaBaslat(h) {
    hizalanan = h;
    C.hedef = { id: h.gz || h.key, v: O.vektor(h) };
    $("#hizala").classList.add("acik");
    $("#hizala .hmetin").textContent = `${h.ad}: gökyüzündeki gerçek ${h.ad} ortadaki halkanın tam içine gelince ✔'e bas.`;
    ses.konus(`Telefonu ${h.ad} yönüne doğrult. Gerçek ${h.ad} ortadaki halkanın içine gelince yeşil düğmeye bas.`);
  }
  function hizalamaTamam() {
    const h = hizalanan; if (!h) return;
    const r = O.hizala(h);
    hizalamalar.push(r.fark);
    const ort = hizalamalar.reduce((a, b) => a + b, 0) / hizalamalar.length;
    $("#hizala").classList.remove("acik"); C.hedef = null; hizalanan = null;
    pusulaDurum(r.renk);
    panelAc("Sonuç", ic => {
      ic.innerHTML = `<div class="sonuc"><span class="yuz buyukyuz">${YUZ[r.renk]}</span>
        <p>Pusula <b>${sayi(Math.abs(r.fark), 1)}°</b> ${r.fark > 0 ? "sağa" : "sola"} şaşıyor${Math.abs(r.yukseklikFark) > 3 ? `, yükseklik farkı ${sayi(r.yukseklikFark, 1)}°` : ""}.</p>
        <p class="not">${r.renk === "yesil" ? "Çok iyi! Ekrandaki gökyüzü gerçekle örtüşüyor." : r.renk === "sari" ? "Bu farkı düzeltebilirim." : "Hata büyük. Önce telefonu havada 8 çizer gibi çevir, sonra tekrar dene. Yine de düzeltebilirim."}</p>
        ${hizalamalar.length > 1 ? `<p class="not">${hizalamalar.length} ölçümün ortalaması: ${sayi(ort, 1)}°</p>` : ""}</div>
        <div class="dugmeler"><button class="buyuk" id="duzelt">✔ Düzelt</button>
        <button class="buyuk ikinci" id="birDaha">✨ Başka bir yıldızla da dene</button>
        ${r.renk === "kirmizi" ? '<button class="buyuk ikinci" id="sekiz2">∞ 8 çiz</button>' : ""}</div>`;
      ic.querySelector("#duzelt").onclick = () => {
        S.duzeltme = ort; ayar.duzeltme = ort; ayar.duzeltmeZaman = Date.now(); ayarKaydet();
        pusulaDurum(Math.abs(r.fark) > 15 ? "sari" : "yesil");
        panelKapat(); ses.konus("Düzelttim. Şimdi ekrandaki gökyüzü gerçeğiyle örtüşmeli.");
      };
      ic.querySelector("#birDaha").onclick = () => hizalamaSec();
      const s2 = ic.querySelector("#sekiz2"); if (s2) s2.onclick = () => sekizGoster();
    });
    ses.konus(r.renk === "yesil" ? "Harika! Pusula çok doğru." : r.renk === "sari" ? `Pusula ${sayi(Math.abs(r.fark))} derece şaşıyor. Düzeltebilirim.` :
      "Pusula çok şaşıyor. Telefonu havada sekiz çizer gibi çevirelim.");
  }

  function sekizGoster() {
    const el = $("#sekiz"); el.classList.add("acik");
    ses.konus("Telefonu havada, yan yatmış bir sekiz çizer gibi birkaç kez çevir. Telefonu bileğinle de döndür.");
    clearTimeout(sekizGoster.z);
    sekizGoster.z = setTimeout(() => { el.classList.remove("acik"); ses.konus("Tamam. Şimdi pusulayı tekrar deneyelim."); }, 12000);
  }

  /* ---------------- ayarlar (ebeveyn köşesi) ---------------- */
  function ayarPaneli() {
    panelAc("Ebeveyn köşesi", ic => {
      const yer = G.yer;
      ic.innerHTML = `
        <div class="ayarlar">
          <label>Mod <select id="aMod"><option value="deniz">Deniz modu</option><option value="ogren">Öğren modu</option></select></label>
          <label><input type="checkbox" id="aKamera"> Kamera görüntüsü</label>
          <label><input type="checkbox" id="aKirmizi"> Gece kırmızı ekran</label>
          <label><input type="checkbox" id="aEtiket"> Yazılar</label>
          <label><input type="checkbox" id="aSamanyolu"> Samanyolu</label>
          <label><input type="checkbox" id="aButun"> Öğren modunda 88 takımyıldızın hepsi</label>
          <label><input type="checkbox" id="aUfuk"> Ufkun altındakileri de göster</label>
          <label><input type="checkbox" id="aSes"> Ses</label>
          <label>Yıldız sayısı (en sönük kadir): <b id="vKadir"></b><input type="range" id="aKadir" min="3" max="6.5" step="0.5"></label>
          <label>Kamera görüş açısı: <b id="vGorus"></b><input type="range" id="aGorus" min="40" max="100" step="1"></label>
          <p>Pusula düzeltmesi: <b>${sayi(S.duzeltme, 1)}°</b> · Kaynak: ${S.kaynak}${S.mutlak ? " (kuzeye göre)" : ""}</p>
          <p>Konum: <b>${yer.ad}</b> (${sayi(yer.enlem, 2)}°, ${sayi(yer.boylam, 2)}°)
            <button class="kucuk" id="aKonum">Konumu yenile</button> <button class="kucuk" id="aAnkara">Ankara</button></p>
          <p><button class="kucuk" id="aSifir">Yıldızları sıfırla</button></p>
          <details><summary>Kaynaklar ve lisanslar</summary>
            <p>Hesap: Astronomy Engine, Don Cross (MIT). Yıldızlar: HYG Database v4.1, astronexus (CC BY-SA 4.0;
            türetilmiş yıldız dosyası da CC BY-SA 4.0). Takımyıldız çizgileri ve Samanyolu: d3-celestial, Olaf Frohn (BSD-3).
            Derin gök: OpenNGC, Mattia Verga (CC BY-SA 4.0). Hikâyeler ve uygulama: Deniz'in Gökyüzü.</p></details>
          <p class="not">Sürüm ${SURUM}</p>
        </div>`;
      const bag = (id, alan, sonra) => {
        const el = ic.querySelector(id);
        if (el.type === "checkbox") el.checked = !!ayar[alan]; else el.value = ayar[alan];
        el.onchange = el.oninput = () => {
          ayar[alan] = el.type === "checkbox" ? el.checked : el.type === "range" ? +el.value : el.value;
          ayarKaydet(); sonra && sonra();
        };
      };
      const kadirAlan = () => ayar.mod === "ogren" ? "kadirOgren" : "kadirDeniz";
      bag("#aMod", "mod", () => { modUygula(); ayarPaneli(); });
      bag("#aKamera", "kamera", () => ayar.kamera ? kameraAc() : kameraKapat());
      bag("#aKirmizi", "kirmizi", kirmiziUygula);
      bag("#aEtiket", "etiket"); bag("#aSamanyolu", "samanyolu"); bag("#aButun", "butunTakim");
      bag("#aUfuk", "ufukAlti"); bag("#aSes", "ses");
      bag("#aKadir", kadirAlan(), () => ic.querySelector("#vKadir").textContent = sayi(ayar[kadirAlan()], 1));
      ic.querySelector("#vKadir").textContent = sayi(ayar[kadirAlan()], 1);
      bag("#aGorus", "kameraGorus", () => { C.kameraGorus = ayar.kameraGorus; ic.querySelector("#vGorus").textContent = ayar.kameraGorus + "°"; });
      ic.querySelector("#vGorus").textContent = ayar.kameraGorus + "°";
      ic.querySelector("#aKonum").onclick = () => konumAl(true);
      ic.querySelector("#aAnkara").onclick = () => { G.yer = { enlem: 39.93, boylam: 32.86, ad: "Ankara", gps: false }; ayar.yer = G.yer; ayarKaydet(); G.hesapla(); ayarPaneli(); };
      ic.querySelector("#aSifir").onclick = () => {
        if (!confirm("Bütün yıldızlar ve koleksiyon silinsin mi?")) return;
        O.durum = { yildiz: 0, bulunan: {} }; oyunKaydet(); yildizSayaci();
      };
    });
  }

  /* ---------------- kamera, konum, mod ---------------- */
  async function kameraAc() {
    const v = $("#video");
    try {
      const akis = await navigator.mediaDevices.getUserMedia({ audio: false,
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
      v.srcObject = akis; await v.play().catch(() => {});
      C.video = v; C.kameraAcik = true; document.body.classList.add("kamerali");
    } catch (e) {
      C.kameraAcik = false; document.body.classList.remove("kamerali");
      if (!kameraAc.tekrar) { kameraAc.tekrar = true; setTimeout(kameraAc, 1200); return; }   // ilk izin anında bir kez daha dene
      toast("Kamera açılamadı; gökyüzü çizimle gösteriliyor.");
    }
    kameraAc.tekrar = false;
  }
  function kameraKapat() {
    const v = $("#video");
    if (v.srcObject) v.srcObject.getTracks().forEach(t => t.stop());
    v.srcObject = null; C.kameraAcik = false; document.body.classList.remove("kamerali");
  }
  function konumAl(zorla) {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(p => {
      G.yer = { enlem: p.coords.latitude, boylam: p.coords.longitude, ad: "Bulunduğun yer", gps: true };
      ayar.yer = G.yer; ayarKaydet(); G.hesapla();
      if (zorla) { toast("Konum güncellendi."); if ($("#panel").classList.contains("acik")) ayarPaneli(); }
    }, () => { if (zorla) toast("Konum alınamadı; son konum kullanılıyor."); },
    { enableHighAccuracy: false, timeout: 15000, maximumAge: 3600e3 });
  }
  function modUygula() {
    document.body.dataset.mod = ayar.mod;
    ayar.kadir = ayar.mod === "ogren" ? ayar.kadirOgren : ayar.kadirDeniz;
  }
  function kirmiziUygula() { document.body.classList.toggle("kirmizi", !!ayar.kirmizi); }

  let toastZ;
  function toast(m) {
    const t = $("#toast"); t.textContent = m; t.classList.add("acik");
    clearTimeout(toastZ); toastZ = setTimeout(() => t.classList.remove("acik"), 3500);
  }

  /* ---------------- dokunma ---------------- */
  function dokunmaKur(tuval) {
    const parmak = new Map();
    let basla = null, surukle = false, pinch = null;
    tuval.addEventListener("pointerdown", e => {
      tuval.setPointerCapture(e.pointerId);
      parmak.set(e.pointerId, [e.clientX, e.clientY]);
      if (parmak.size === 1) { basla = { x: e.clientX, y: e.clientY, t: performance.now() }; surukle = false; }
      if (parmak.size === 2) {
        const [a, b] = [...parmak.values()];
        pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), g: C.gorus };
      }
    });
    tuval.addEventListener("pointermove", e => {
      if (!parmak.has(e.pointerId)) return;
      const onceki = parmak.get(e.pointerId);
      parmak.set(e.pointerId, [e.clientX, e.clientY]);
      if (parmak.size === 2 && pinch && !C.kameraAcik) {
        const [a, b] = [...parmak.values()];
        const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        C.gorus = Math.max(8, Math.min(120, pinch.g * pinch.d / d));
        surukle = true; return;
      }
      if (basla && Math.hypot(e.clientX - basla.x, e.clientY - basla.y) > 10) surukle = true;
      if (surukle && S.kaynak === "elle" && parmak.size === 1) {
        const k = 180 / Math.PI / C.f;
        S.surukle((e.clientX - onceki[0]) * k, (e.clientY - onceki[1]) * k);
      }
    });
    const bitti = e => {
      parmak.delete(e.pointerId);
      if (parmak.size < 2) pinch = null;
      if (parmak.size === 0 && basla && !surukle && performance.now() - basla.t < 600) dokun(basla.x, basla.y);
      if (parmak.size === 0) basla = null;
    };
    tuval.addEventListener("pointerup", bitti);
    tuval.addEventListener("pointercancel", e => { parmak.delete(e.pointerId); basla = null; pinch = null; });
    tuval.addEventListener("wheel", e => {
      e.preventDefault();
      if (!C.kameraAcik) C.gorus = Math.max(8, Math.min(120, C.gorus * (e.deltaY > 0 ? 1.1 : 0.9)));
    }, { passive: false });
  }
  function dokun(x, y) {
    const n = C.enYakin(x, y, 40);
    if (n) { bilgiGoster({ tur: n.tur, id: n.id }); return; }
    // boş yere dokunuldu: o noktanın takımyıldızı
    const v = C.geriIzdus(x, y);
    const k = G.takimyildiziBul(v);
    if (k && G.takimMap.has(k)) bilgiGoster({ tur: "takim", id: k });
  }

  /* ---------------- güneş uyarısı ve gündüz ---------------- */
  let sonGunesUyari = 0, gunduzSoylendi = false;
  function gunesKontrol(t) {
    const gun = G.gunes;
    if (!gun) return;
    const yakin = gun.alt > -1 && O.aci(S.F, gun.v) < 25;
    $("#gunesUyari").classList.toggle("acik", yakin);
    if (yakin && t - sonGunesUyari > 30000) { ses.konus("Güneş'e bakma! Gözlerini acıtır."); sonGunesUyari = t; }
    if (!gunduzSoylendi && gun.alt > -6) {
      gunduzSoylendi = true;
      setTimeout(() => ses.konus("Şu an hava aydınlık. Yıldızlar şimdi görünmez ama nerede olduklarını sana gösterebilirim."), 2500);
    }
  }

  /* ---------------- pusula sıçrama izleme ---------------- */
  let oncekiAz = null, oncekiT = 0, sonSicrama = 0;
  function sicramaKontrol(t) {
    if (S.kaynak === "elle" || !S.mutlak) return;
    const { az, alt } = S.hamAzAlt();
    if (Math.abs(alt) > 70) { oncekiAz = null; return; }
    if (oncekiAz != null && t - oncekiT < 200) {
      const d = Math.abs(((az - oncekiAz + 540) % 360) - 180);
      const jiro = S.jiroHiz == null ? 0 : Math.abs(S.jiroHiz) * (t - oncekiT) / 1000;
      if (d > 25 && jiro < 6 && t - sonSicrama > 20000) {
        sonSicrama = t; pusulaDurum("sari");
        toast("Pusula birden şaştı: yakında demir, araba ya da mıknatıs olabilir.");
      }
    }
    oncekiAz = az; oncekiT = t;
  }

  /* ---------------- döngü ---------------- */
  function kare(t) {
    if (!G.Q || Date.now() - G.sonHesap > 4000) G.hesapla();
    modUygula();
    S.guncelle();
    if (hizalanan) C.hedef.v = O.vektor(hizalanan);
    C.ciz(ayar, t);
    O.kare(t);
    gunesKontrol(t);
    sicramaKontrol(t);
    requestAnimationFrame(kare);
  }

  /* ---------------- açılış ---------------- */
  async function basla(mod) {
    ayar.mod = mod; ayarKaydet(); modUygula();
    ses.kilitAc();
    await S.izinIste();
    S.baslat();
    if (ayar.kamera) kameraAc();
    konumAl(false);
    $("#acilis").classList.add("gizli");
    if (mod === "deniz") ses.konus("Merhaba Deniz! Telefonu gökyüzüne doğrult. Bir yıldıza dokunursan sana onu anlatırım.");
  }

  async function kur() {
    C.kur($("#tuval"));
    dokunmaKur($("#tuval"));
    kirmiziUygula(); modUygula(); yildizSayaci();
    $("#acilis .yukleniyor").textContent = "Yıldızlar hazırlanıyor…";
    await G.yukle("veri/");
    G.hesapla();
    $("#acilis .yukleniyor").textContent = "";
    $("#acilis").classList.add("hazir");
    requestAnimationFrame(kare);

    $("#modDeniz").onclick = () => basla("deniz");
    $("#modOgren").onclick = () => basla("ogren");
    $("#bulBtn").onclick = () => bulPaneli();
    $("#bulDur").onclick = () => { O.bulBitir(); $("#bulDur").classList.remove("acik"); ses.konus("Tamam, aramayı bıraktık."); };
    $("#kolBtn").onclick = () => koleksiyonPaneli();
    $("#yildizRozet").onclick = () => koleksiyonPaneli();
    $("#pusulaBtn").onclick = () => pusulaPaneli();
    $("#kameraBtn").onclick = () => { ayar.kamera = !ayar.kamera; ayarKaydet(); ayar.kamera ? kameraAc() : kameraKapat(); };
    $("#geceBtn").onclick = () => { ayar.kirmizi = !ayar.kirmizi; ayarKaydet(); kirmiziUygula(); };
    $("#panel .kapat").onclick = panelKapat;
    $("#balon .kapat").onclick = bilgiKapat;
    $("#balon .tekrar").onclick = () => sonBilgi && ses.konus(sonBilgi.cocuk + (ayar.mod === "ogren" && sonBilgi.bilgi ? " " + sonBilgi.bilgi : ""));
    $("#hizala .tamam").onclick = hizalamaTamam;
    $("#hizala .vazgec").onclick = () => { $("#hizala").classList.remove("acik"); C.hedef = null; hizalanan = null; };
    $("#sekiz").onclick = () => $("#sekiz").classList.remove("acik");
    // ebeveyn köşesi: Deniz modunda 1 sn basılı tut, Öğren modunda dokun
    const disli = $("#ayarBtn");
    let basiliZ = null;
    disli.addEventListener("pointerdown", () => {
      if (ayar.mod === "ogren") return;
      disli.classList.add("basili");
      basiliZ = setTimeout(() => { disli.classList.remove("basili"); ayarPaneli(); }, 1000);
    });
    const birak = () => { clearTimeout(basiliZ); disli.classList.remove("basili"); };
    disli.addEventListener("pointerup", birak); disli.addEventListener("pointerleave", birak);
    disli.addEventListener("click", () => { if (ayar.mod === "ogren") ayarPaneli(); });

    S.dinle(olay => { if (olay === "elle") toast("Yön sensörü yok: parmakla sürükleyerek bak."); });

    if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
      navigator.serviceWorker.register("sw.js").catch(() => {});
    }
  }

  DG.ana = { ayar, bilgiGoster, kutla, oyunKaydet, toast, SURUM };
  kur();
})();
