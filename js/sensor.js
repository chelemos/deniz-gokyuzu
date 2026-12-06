/* Deniz'in Gökyüzü: cihazın yönü.
   Çıktı: kamera eksenleri dünya (ENU) çerçevesinde: F (ileri), R (sağ), U (yukarı).
   Android Chrome: deviceorientationabsolute (kuzeye göre). iPad/iPhone Safari: deviceorientation +
   webkitCompassHeading. Sensör yoksa parmakla sürükleme (elle mod). */
(function () {
  "use strict";
  const D = Math.PI / 180;
  const S = {
    kaynak: "yok",          // "android" | "ios" | "goreli" | "elle"
    mutlak: false,
    olayVar: false,
    hamF: [0, 1, 0], hamR: [1, 0, 0], hamU: [0, 0, 1],   // düzeltmesiz
    F: [0, 1, 0], R: [1, 0, 0], U: [0, 0, 1],            // düzeltmeli + yumuşatılmış
    duzeltme: 0,            // pusula düzeltmesi (derece, kamera yönünden çıkarılır)
    iosOfset: null, iosDogruluk: null,
    elleAz: 180, elleAlt: 35,
    sonOlay: 0,
    dinleyiciler: [],
    jiroHiz: null,          // dünya dikey eksenine göre dönüş hızı (derece/sn), test için
    yumusak: 0.35,
  };

  const ekranAcisi = () => {
    if (screen.orientation && typeof screen.orientation.angle === "number") return screen.orientation.angle;
    return typeof window.orientation === "number" ? window.orientation : 0;
  };

  /* W3C: R = Rz(alfa) Rx(beta) Ry(gama); cihaz -> dünya */
  function matris(a, b, g) {
    const cX = Math.cos(b * D), cY = Math.cos(g * D), cZ = Math.cos(a * D);
    const sX = Math.sin(b * D), sY = Math.sin(g * D), sZ = Math.sin(a * D);
    return [
      [cZ * cY - sZ * sX * sY, -cX * sZ, cY * sZ * sX + cZ * sY],
      [cY * sZ + cZ * sX * sY, cZ * cX, sZ * sY - cZ * cY * sX],
      [-cX * sY, sX, cX * cY],
    ];
  }
  const carp = (M, v) => [M[0][0] * v[0] + M[0][1] * v[1] + M[0][2] * v[2],
    M[1][0] * v[0] + M[1][1] * v[1] + M[1][2] * v[2], M[2][0] * v[0] + M[2][1] * v[1] + M[2][2] * v[2]];
  const nokta = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const normal = v => { const n = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / n, v[1] / n, v[2] / n]; };
  const capraz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  S.nokta = nokta; S.normal = normal; S.capraz = capraz;

  function zDondur(v, der) {   // dünya dikey ekseni etrafında saat yönünün tersine
    const c = Math.cos(der * D), s = Math.sin(der * D);
    return [c * v[0] - s * v[1], s * v[0] + c * v[1], v[2]];
  }

  function eksenleriAyarla(M) {
    const t = ekranAcisi() * D;
    const sagC = [Math.cos(t), -Math.sin(t), 0], ustC = [Math.sin(t), Math.cos(t), 0];
    S.hamF = carp(M, [0, 0, -1]);
    S.hamR = carp(M, sagC);
    S.hamU = carp(M, ustC);
    S.sonOlay = performance.now();
  }

  /* Düzeltme (pusula) uygula ve yumuşat: her karede çağrılır */
  S.guncelle = () => {
    if (S.kaynak === "elle") {
      const F = DG.gok.vektor(S.elleAz, S.elleAlt);
      const R = normal(capraz(F, [0, 0, 1]));
      S.F = F; S.R = R; S.U = capraz(R, F);
      return;
    }
    // düzeltme: kamera yönü azimutu "duzeltme" kadar azalsın -> saat yönünün tersine döndür
    const hF = zDondur(S.hamF, S.duzeltme), hU = zDondur(S.hamU, S.duzeltme);
    const k = S.yumusak;
    let F = normal(S.F.map((x, i) => x + (hF[i] - x) * (1 - k)));
    let U = S.U.map((x, i) => x + (hU[i] - x) * (1 - k));
    // dikleştir
    const d = nokta(U, F);
    U = normal(U.map((x, i) => x - d * F[i]));
    S.F = F; S.U = U; S.R = capraz(F, U);
  };

  /* Ham kamera yönü (düzeltmesiz), pusula testi için */
  S.hamAzAlt = () => DG.gok.azAlt(S.hamF);
  S.azAlt = () => DG.gok.azAlt(S.F);

  function androidOlay(e) {
    if (e.alpha == null) return;
    S.kaynak = "android"; S.mutlak = true; S.olayVar = true;
    eksenleriAyarla(matris(e.alpha, e.beta, e.gamma));
  }

  function iosOlay(e) {
    if (e.alpha == null) return;
    if (S.kaynak === "android") return;
    S.olayVar = true;
    const h = e.webkitCompassHeading;
    if (typeof h === "number" && h >= 0) {
      S.kaynak = "ios"; S.mutlak = true;
      S.iosDogruluk = e.webkitCompassAccuracy;
      // Telefon düz sayılabilecek kadar yatıksa pusula, cihazın üst kenarının yönünü verir:
      // mutlak alfa = 360 - pusula. Ofset yalnız bu durumda (yavaşça) güncellenir.
      if (Math.abs(e.beta) < 50 && Math.abs(e.gamma) < 50) {
        const ofset = ((360 - h) - e.alpha + 720) % 360;
        if (S.iosOfset == null) S.iosOfset = ofset;
        else {
          let fark = ((ofset - S.iosOfset + 540) % 360) - 180;
          S.iosOfset = (S.iosOfset + fark * 0.1 + 360) % 360;
        }
      }
    } else if (S.kaynak !== "ios") {
      S.kaynak = e.absolute ? "android" : "goreli";
      S.mutlak = !!e.absolute;
    }
    const alfa = e.alpha + (S.iosOfset || 0);
    eksenleriAyarla(matris(alfa, e.beta, e.gamma));
  }

  function hareketOlay(e) {
    const r = e.rotationRate;
    if (!r || r.alpha == null) return;
    // rotationRate: alpha z ekseni, beta x ekseni, gamma y ekseni etrafında (derece/sn), cihaz çerçevesinde
    const t = ekranAcisi() * D;   // cihaz eksenlerinin dünya karşılıkları, kamera eksenlerinden
    const sag = S.hamR, ust = S.hamU, ileri = S.hamF;
    // cihaz x = cos t * sag + sin t * ust ; cihaz y = -sin t * sag + cos t * ust ; cihaz z = -ileri
    const x = sag.map((v, i) => Math.cos(t) * v + Math.sin(t) * ust[i]);
    const y = sag.map((v, i) => -Math.sin(t) * v + Math.cos(t) * ust[i]);
    const z = ileri.map(v => -v);
    const w = [0, 1, 2].map(i => x[i] * r.beta + y[i] * r.gamma + z[i] * r.alpha);
    S.jiroHiz = w[2];   // + : yukarıdan bakınca saat yönünün tersine
    S.jiroZaman = performance.now();
    S.dinleyiciler.forEach(f => f("jiro", S.jiroHiz));
  }

  /* İzinler: iOS dokunuş içinde ister */
  S.izinIste = async () => {
    try {
      if (typeof DeviceOrientationEvent !== "undefined" && DeviceOrientationEvent.requestPermission) {
        const c = await DeviceOrientationEvent.requestPermission();
        if (c !== "granted") return false;
      }
      if (typeof DeviceMotionEvent !== "undefined" && DeviceMotionEvent.requestPermission) {
        await DeviceMotionEvent.requestPermission().catch(() => {});
      }
    } catch (e) { return false; }
    return true;
  };

  S.baslat = () => {
    if ("ondeviceorientationabsolute" in window) window.addEventListener("deviceorientationabsolute", androidOlay);
    window.addEventListener("deviceorientation", iosOlay);
    window.addEventListener("devicemotion", hareketOlay);
    // 1,5 sn içinde olay gelmezse elle moda geç
    setTimeout(() => { if (!S.olayVar) S.elleModa(); }, 1500);
  };

  S.elleModa = () => {
    S.kaynak = "elle"; S.mutlak = false;
    S.dinleyiciler.forEach(f => f("elle"));
  };

  S.surukle = (dxDer, dyDer) => {
    S.elleAz = (S.elleAz - dxDer + 360) % 360;
    S.elleAlt = Math.max(-89, Math.min(89, S.elleAlt + dyDer));
  };

  S.dinle = f => S.dinleyiciler.push(f);

  window.DG = window.DG || {};
  window.DG.sensor = S;
})();
