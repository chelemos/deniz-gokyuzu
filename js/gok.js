/* Deniz'in Gökyüzü: gök hesabı.
   Dünya çerçevesi ENU: x doğu, y kuzey, z yukarı. Hesap motoru: Astronomy Engine (MIT, Don Cross). */
(function (kok) {
  "use strict";
  const A = kok.Astronomy || (typeof require !== "undefined" ? require("./astronomy.browser.min.js") : null);
  const D = Math.PI / 180;

  const GEZEGEN = [
    { id: "Sun", ad: "Güneş", renk: "#ffd84a", boy: 14 },
    { id: "Moon", ad: "Ay", renk: "#f4f1e6", boy: 16 },
    { id: "Mercury", ad: "Merkür", renk: "#c9b8a6", boy: 5 },
    { id: "Venus", ad: "Venüs", renk: "#fff6d8", boy: 9 },
    { id: "Mars", ad: "Mars", renk: "#ff7a4d", boy: 7 },
    { id: "Jupiter", ad: "Jüpiter", renk: "#f2d6b0", boy: 9 },
    { id: "Saturn", ad: "Satürn", renk: "#ecd9a0", boy: 8 },
    { id: "Uranus", ad: "Uranüs", renk: "#a9e6ef", boy: 4, ogren: true },
    { id: "Neptune", ad: "Neptün", renk: "#7fa2ff", boy: 4, ogren: true },
  ];

  const G = {
    A, GEZEGEN,
    veri: null,          // yüklenen JSON'lar
    yer: { enlem: 39.93, boylam: 32.86, ad: "Ankara", gps: false },
    zaman: null,         // Date (null = şimdi)
    yildizJ: null,       // Float32Array J2000 birim vektörleri
    yildizH: null,       // Float32Array ENU (kırılma dahil)
    Q: null,             // EQJ -> ENU matrisi (satır düzeni 3x3)
    gezegenler: [],      // [{id, ad, v:[x,y,z], az, alt, ...}]
    sonHesap: 0,
  };

  G.simdi = () => (G.zaman ? new Date(G.zaman.getTime()) : new Date());

  function birim(raDer, decDer) {
    const r = raDer * D, d = decDer * D, c = Math.cos(d);
    return [c * Math.cos(r), c * Math.sin(r), Math.sin(d)];
  }
  G.birim = birim;

  /* EQJ -> ENU dönüşüm matrisi: motorun HOR çerçevesi (x kuzey, y batı, z tepe) -> ENU (-y, x, z) */
  function matris(tarih) {
    const t = A.MakeTime(tarih);
    const o = new A.Observer(G.yer.enlem, G.yer.boylam, 0);
    const r = A.Rotation_EQJ_HOR(t, o);
    const sut = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map(e => {
      const h = A.RotateVector(r, new A.Vector(e[0], e[1], e[2], t));
      return [-h.y, h.x, h.z];
    });
    // sut[j] = j. eksenin ENU karşılığı -> Q[i][j] = sut[j][i]
    return [[sut[0][0], sut[1][0], sut[2][0]], [sut[0][1], sut[1][1], sut[2][1]], [sut[0][2], sut[1][2], sut[2][2]]];
  }

  function kirilma(altDer) {
    if (altDer < -2) return 0;
    return A.Refraction("normal", altDer);
  }

  /* J2000 birim vektör -> ENU (kırılma dahil), çıktı dizisine yazar */
  function donustur(Q, x, y, z, cikti, i) {
    let e = Q[0][0] * x + Q[0][1] * y + Q[0][2] * z;
    let n = Q[1][0] * x + Q[1][1] * y + Q[1][2] * z;
    let u = Q[2][0] * x + Q[2][1] * y + Q[2][2] * z;
    if (u > -0.04 && u < 0.5) {      // ufka yakınsa kırılma ekle
      const alt = Math.asin(Math.max(-1, Math.min(1, u))) / D;
      const yeni = (alt + kirilma(alt)) * D;
      const h = Math.hypot(e, n) || 1, ch = Math.cos(yeni);
      e = e / h * ch; n = n / h * ch; u = Math.sin(yeni);
    }
    cikti[i] = e; cikti[i + 1] = n; cikti[i + 2] = u;
  }
  G.donustur = (x, y, z) => { const c = [0, 0, 0]; donustur(G.Q, x, y, z, c, 0); return c; };

  G.azAlt = v => {
    const az = (Math.atan2(v[0], v[1]) / D + 360) % 360;
    return { az, alt: Math.asin(Math.max(-1, Math.min(1, v[2]))) / D };
  };
  G.vektor = (az, alt) => {
    const a = az * D, h = alt * D, c = Math.cos(h);
    return [c * Math.sin(a), c * Math.cos(a), Math.sin(h)];
  };
  /* ENU -> J2000 RA (saat) / Dec (derece): Q diktir, tersi devriği */
  G.ekvatoral = v => {
    const Q = G.Q;
    const x = Q[0][0] * v[0] + Q[1][0] * v[1] + Q[2][0] * v[2];
    const y = Q[0][1] * v[0] + Q[1][1] * v[1] + Q[2][1] * v[2];
    const z = Q[0][2] * v[0] + Q[1][2] * v[1] + Q[2][2] * v[2];
    return { ra: ((Math.atan2(y, x) / D + 360) % 360) / 15, dec: Math.asin(Math.max(-1, Math.min(1, z))) / D };
  };
  G.takimyildiziBul = v => {
    const e = G.ekvatoral(v);
    return A.Constellation(e.ra, e.dec).symbol;
  };

  G.yukle = async (temel = "veri/") => {
    const al = async ad => (await fetch(temel + ad)).json();
    const [y, t, s, d] = await Promise.all(["yildizlar.json", "takimyildizlar.json", "samanyolu.json",
      "derin.json"].map(al));
    G.kur({ yildiz: y, takim: t, samanyolu: s, derin: d });
  };

  G.kur = veri => {
    G.veri = veri;
    const Y = veri.yildiz.y;
    G.yildizJ = new Float32Array(Y.length * 3);
    G.yildizH = new Float32Array(Y.length * 3);
    Y.forEach((s, i) => { const b = birim(s[0], s[1]); G.yildizJ.set(b, i * 3); });
    G.hip = new Map(Y.map((s, i) => [s[8], i]));
    for (const k of veri.takim) {
      k.hatJ = k.hat.map(h => h.map(p => birim(p[0], p[1])));
      k.etiketJ = k.etiket.map(p => birim(p[0], p[1]));
    }
    G.takimMap = new Map(veri.takim.map(k => [k.id, k]));
    for (const d of veri.derin) d.j = birim(d.ra, d.dec);
    G.derinMap = new Map(veri.derin.map(d => [d.id, d]));
    for (const s of veri.samanyolu) s.polJ = s.poligon.map(p => p.map(q => birim(q[0], q[1])));
  };

  /* Bütün konumları güncelle (birkaç saniyede bir yeter) */
  G.hesapla = () => {
    const tarih = G.simdi();
    G.Q = matris(tarih);
    const Q = G.Q, J = G.yildizJ, H = G.yildizH;
    for (let i = 0; i < J.length; i += 3) donustur(Q, J[i], J[i + 1], J[i + 2], H, i);
    for (const k of G.veri.takim) {
      k.hatH = k.hatJ.map(h => h.map(p => G.donustur(p[0], p[1], p[2])));
      k.etiketH = k.etiketJ.map(p => G.donustur(p[0], p[1], p[2]));
    }
    for (const d of G.veri.derin) d.h = G.donustur(d.j[0], d.j[1], d.j[2]);
    for (const s of G.veri.samanyolu) {
      s.polH = s.polJ.map(p => p.map(q => {
        const x = q[0], y = q[1], z = q[2];
        return [Q[0][0] * x + Q[0][1] * y + Q[0][2] * z, Q[1][0] * x + Q[1][1] * y + Q[1][2] * z,
          Q[2][0] * x + Q[2][1] * y + Q[2][2] * z];
      }));
    }
    const t = A.MakeTime(tarih), o = new A.Observer(G.yer.enlem, G.yer.boylam, 0);
    G.gezegenler = GEZEGEN.map(g => {
      const eq = A.Equator(g.id, t, o, true, true);
      const hz = A.Horizon(t, o, eq.ra, eq.dec, "normal");
      const sonuc = Object.assign({}, g, { az: hz.azimuth, alt: hz.altitude, v: G.vektor(hz.azimuth, hz.altitude),
        uzaklikKm: eq.dist * 149597870.7 });
      if (g.id !== "Sun") {
        const il = A.Illumination(g.id, t);
        sonuc.kadir = il.mag; sonuc.evre = il.phase_fraction;
      }
      return sonuc;
    });
    G.gunes = G.gezegenler[0];
    G.ay = G.gezegenler[1];
    G.ay.evreAci = A.MoonPhase(t);   // 0 yeni ay, 90 ilk dördün, 180 dolunay, 270 son dördün
    G.sonHesap = Date.now();
  };

  /* Bir hedefin doğuş/batış saatleri (gezegen ya da sabit nokta) */
  G.dogusBatis = (hedef) => {
    const o = new A.Observer(G.yer.enlem, G.yer.boylam, 0);
    const bas = A.MakeTime(G.simdi());
    let govde = hedef.id;
    if (!GEZEGEN.some(g => g.id === hedef.id)) {
      A.DefineStar("Star1", hedef.ra / 15, hedef.dec, 1000);
      govde = "Star1";
    }
    const dogus = A.SearchRiseSet(govde, o, +1, bas, 1.1);
    const batis = A.SearchRiseSet(govde, o, -1, bas, 1.1);
    return { dogus: dogus && dogus.date, batis: batis && batis.date };
  };

  G.yonAdi = az => ["kuzey", "kuzeydoğu", "doğu", "güneydoğu", "güney", "güneybatı", "batı", "kuzeybatı"][
    Math.round(az / 45) % 8];

  kok.DG = kok.DG || {};
  kok.DG.gok = G;
  if (typeof module !== "undefined") module.exports = G;
})(typeof window !== "undefined" ? window : globalThis);
