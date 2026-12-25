'use strict';
/* DOT LAB - Stufe 8 O1: Objektmodell (window.DotObjects).
   Ein Objekt ist eine erweiterte Ebene (S.layers[i]), keine Parallelstruktur. Optionale Felder:
     place:  'with' | 'own' | 'asis'   Platz im Bild. with = geht mit dem Projekt-Look (Rolle 'src'), asis = bleibt wie es ist (Rolle 'top'),
                                        own = eigener Look (Rolle 'top', Ergebnis liegt ueber dem Projekt-Look). Rolle 'bg' (Papier-Ersatz) hat keinen Platz.
                                        Die Rolle ist die Wahrheit: passt place nicht zur Rolle (altes Bedienfeld aendert nur die Rolle), gilt der aus der Rolle abgeleitete Platz.
     look:   null | { adj, style, col, fx }   eigener Look in der Gestalt der gleichnamigen Felder von S (wirkt bei place 'own')
     shape:  null | { zone, inv, soft, str }  Form: zone ist ein Schluessel im Formregister (Pixelmaske in Bildkoordinaten der Ebene, 1 Byte je Punkt)
                                        oder 'subject' (Freistellmaske der Quelle, nur zusammen mit follow sinnvoll). inv = umkehren, soft = weicher Rand in px, str = Staerke 0..1
     follow: bool                       Ebene (und Form) wie die Quelle mit S.frame platziert statt mit der eigenen Lage: deckungsgleich mit der Quelle
   Teil 1 (rein, ohne DOM/GL, per Node testbar): Normalisieren, Platz, Look-Kopie, Formregister, Hilfen fuers Packen.
   Teil 2 (Engine): E.objUni (Uniforms Form/follow fuer den Pass 'layer') und E.layers-Huelle fuer Ebenen mit eigenem Look. */
(function (root) {
  /* i18n-done: nur Konsolenmeldungen (console.warn) und Datennamen, keine sichtbaren Texte */
  const PLACES = ['with', 'own', 'asis'];
  const ROLE_OF = { with: 'src', own: 'top', asis: 'top' };
  const SOFT_MAX = 20;       // wie masks.js
  const OWN_MAX = 6;         // Obergrenze eigener Looks je Bild (Leistung); weitere Ebenen rendern ohne eigenen Look
  const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
  const clone = v => JSON.parse(JSON.stringify(v));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  function mergeInto(t, s) { for (const k in s) { if (isObj(s[k]) && isObj(t[k])) mergeInto(t[k], s[k]); else t[k] = clone(s[k]); } return t; }

  /* ---------- Platz ---------- */
  function placeOf(L) {
    if (!L || L.role === 'bg') return 'bg';
    if (PLACES.indexOf(L.place) >= 0 && ROLE_OF[L.place] === L.role) return L.place;
    return L.role === 'src' ? 'with' : 'asis';
  }
  // Platz setzen und die Rolle mitfuehren (with -> src, own/asis -> top); fromS (optional): Look fuer 'own' aus dem Projekt holen, falls noch keiner da ist
  function setPlace(L, p, fromS) {
    if (PLACES.indexOf(p) < 0) return L;
    L.role = ROLE_OF[p]; L.place = p;
    if (p === 'own' && !isObj(L.look) && fromS) ensureLook(L, fromS);
    return L;
  }

  /* ---------- Look ---------- */
  // Look aus dem aktuellen Projekt-Look kopieren (adj, style, col, fx). Masken (Verweis auf die Freistellmaske der Quelle) werden nicht mitkopiert:
  // sie liegen in Quellkoordinaten und passten nicht zur Ebene.
  function copyLook(S) {
    const look = { adj: clone(S.adj), style: clone(S.style), col: clone(S.col), fx: clone(S.fx || []) };
    delete look.style.mask;
    look.fx.forEach(e => { delete e.open; delete e.mask; });
    return look;
  }
  function ensureLook(L, fromS) { if (!isObj(L.look)) L.look = copyLook(fromS); return L.look; }
  // fehlende Felder aus den Vorgaben (Gestalt von defaults()) auffuellen; fxDefaults(id) liefert die Parameter eines Effekts
  function fillLook(look, def, fxDefaults) {
    const out = { adj: mergeInto(clone(def.adj), isObj(look.adj) ? look.adj : {}), style: mergeInto(clone(def.style), isObj(look.style) ? look.style : {}),
      col: mergeInto(clone(def.col), isObj(look.col) ? look.col : {}), fx: [] };
    (Array.isArray(look.fx) ? look.fx : []).forEach((e, i) => {
      if (!isObj(e) || !e.id) return;
      const ne = clone(e); ne.on = e.on !== false; ne.uid = Number.isFinite(e.uid) ? e.uid : 1000 + i;
      ne.p = Object.assign(typeof fxDefaults === 'function' ? (fxDefaults(e.id) || {}) : {}, isObj(e.p) ? e.p : {});
      out.fx.push(ne);
    });
    return out;
  }

  /* ---------- Form ---------- */
  function normalizeShape(s) {
    if (!isObj(s) || typeof s.zone !== 'string' || !s.zone) return null;
    return { zone: s.zone, inv: !!s.inv, soft: clamp(+s.soft || 0, 0, SOFT_MAX), str: s.str == null ? 1 : clamp(+s.str, 0, 1) || 0 };
  }
  // Formregister: Schluessel -> { data, w, h, ver } (ver steigt bei jeder Aenderung; die Engine laedt dann die Textur neu)
  const reg = new Map(); let verN = 0;
  const validMask = (bytes, w, h) => !!bytes && Number.isInteger(w) && Number.isInteger(h) && w > 0 && h > 0 && bytes.length === w * h;
  const masks = {
    set(key, data, w, h) { if (typeof key !== 'string' || !key || !validMask(data, w, h)) return false; reg.set(key, { data, w, h, ver: ++verN }); return true; },
    get(key) { return reg.get(key) || null; },
    has(key) { return reg.has(key); },
    del(key) { return reg.delete(key); },
    keys() { return Array.from(reg.keys()); },
    clear() { reg.clear(); }
  };
  const ownKey = L => 'shape:' + L.uid;
  // Form an der Ebene setzen: Maske (Bytefeld w*h, 255 = innen) ins Register legen und L.shape anlegen
  function setShape(L, data, w, h, opt) {
    opt = opt || {};
    const key = opt.zone || ownKey(L);
    if (!masks.set(key, data, w, h)) return false;
    L.shape = normalizeShape({ zone: key, inv: opt.inv, soft: opt.soft, str: opt.str });
    return true;
  }
  // Form an der Ebene aufheben (eine nur von dieser Ebene benutzte Maske verschwindet aus dem Register)
  function clearShape(L) {
    const z = L.shape && L.shape.zone;
    L.shape = null;
    if (z && z === ownKey(L)) masks.del(z);
  }

  /* ---------- Normalisieren ---------- */
  // Ebene vervollstaendigen und konsistent machen. def = defaults() (fuer look), fxDefaults(id) fuer Effekt-Parameter. Aendert L und gibt L zurueck.
  // Alte Ebenen ohne neue Felder bleiben bildgleich: place wird nur aus der Rolle abgeleitet, look/shape = null, follow = false.
  function normalize(L, def, fxDefaults) {
    if (!isObj(L)) return L;
    if (L.role === 'bg') delete L.place; else L.place = placeOf(L);
    L.follow = !!L.follow; L.locked = !!L.locked;
    L.shape = normalizeShape(L.shape);
    if (isObj(L.look)) { if (def) L.look = fillLook(L.look, def, fxDefaults); }
    else { L.look = null; if (L.place === 'own' && def) L.look = fillLook(copyLook(def), def, fxDefaults); }
    return L;
  }
  const normalizeAll = (layers, def, fxDefaults) => { (layers || []).forEach(L => normalize(L, def, fxDefaults)); return layers; };
  const isOwnLayer = L => !!L && L.on !== false && L.role === 'top' && placeOf(L) === 'own' && isObj(L.look);

  /* ---------- Packen (Projektdatei) ---------- */
  // Zonen, die Ebenen benutzen und im Register liegen ('subject' gehoert der Quelle): [{ key, w, h, bytes }]
  function packZones(layers) {
    const seen = new Set(), out = [];
    (layers || []).forEach(L => {
      const z = L.shape && L.shape.zone; if (!z || z === 'subject' || seen.has(z)) return;
      seen.add(z); const m = reg.get(z); if (m) out.push({ key: z, w: m.w, h: m.h, bytes: m.data });
    });
    return out;
  }
  const zoneMediaKey = key => 'zone:' + key;
  const isZoneMedia = key => typeof key === 'string' && key.indexOf('zone:') === 0;
  const zoneOfMedia = key => key.slice(5);

  const API = { PLACES, ROLE_OF, SOFT_MAX, OWN_MAX, placeOf, setPlace, copyLook, ensureLook, fillLook, normalizeShape, masks, validMask, ownKey, setShape, clearShape,
    normalize, normalizeAll, isOwnLayer, packZones, zoneMediaKey, isZoneMedia, zoneOfMedia };

  /* ---------- Teil 2: Engine ---------- */
  const DE = root.DotEngine && root.DotEngine.prototype;
  if (DE && DE.layers) {
    const E = DE;
    // Engine-Textur der Form: 'subject' = Freistellmaske der Quelle, sonst Register-Eintrag (laedt bei neuer Version neu hoch)
    E.objShapeTex = function (zone) {
      if (zone === 'subject') return (this.masks && this.masks.subject) || null;
      const m = reg.get(zone); if (!m) return null;
      const key = 'z:' + zone, cur = this.masks && this.masks[key];
      if (!cur || cur.ver !== m.ver) { this.setMask(key, null); this.setMask(key, m.data, m.w, m.h); if (this.masks[key]) this.masks[key].ver = m.ver; }
      return this.masks[key] || null;
    };
    // Uniforms Form + follow fuer den Pass 'layer' (immer vollstaendig setzen: Uniforms bleiben je Programm erhalten)
    E.objUni = function (L, R, k) {
      const sh = normalizeShape(L.shape), tx = sh ? this.objShapeTex(sh.zone) : null, F = (R && R.frame) || {}, fol = !!L.follow;
      return { uHasShape: tx ? 1 : 0, uShape: tx ? tx.tex : null, uShapeInv: sh && sh.inv ? 1 : 0, uShapeSoft: sh ? sh.soft * (k || 1) : 0, uShapeStr: sh ? sh.str : 1,
        uFollow: fol ? 1 : 0, uFZoom: F.zoom || 1, uFRot: (F.rot || 0) * Math.PI / 180, uFFit: F.fit === 'contain' ? 1 : 0, uFOff: [F.ox || 0, F.oy || 0], uFFlip: [F.flipX ? -1 : 1, F.flipY ? -1 : 1] };
    };
    const render0 = DE.render;
    DE.render = function (R, o) { const prev = this._o; this._o = o; try { return render0.call(this, R, o); } finally { this._o = prev; } };

    // eine Ebene mit eigenem Look: allein als Farbe + Alpha, durch stageLook mit dem Look der Ebene, dann mit Alpha x Form x Deckkraft und Mischmodus auf f
    E.objRender = function (R, L, f, d, W, H, k, T) {
      const o = this._o || {}, tx = this.LT[L.uid], tg = 'o' + L.uid + '_', T2 = n => (T)(tg + n);
      const A = this.rt(T2('A'), W, H);
      this.pass('layer', A, this.layerUni(R, L, tx, f, W, H, k, 'top', 1));
      let obj = A;   // B2: Objekt ohne eigenen Look (Schatten/Kontur bei "Bleibt wie es ist") zeigt seine Ebenenfarben
      if (isOwnLayer(L)) {
        const R2 = Object.assign({}, R, { adj: L.look.adj, style: L.look.style, col: L.look.col, fx: L.look.fx || [], layers: [], text: Object.assign({}, R.text, { on: false }) });
        const o2 = Object.assign({}, o, { lens: null, tag: (T)(tg), textOverlay: null });
        const ref = o.ref || [W / k, H / k];
        // Stil "ed" (Fehlerverteilung): eigene Textur und eigene Rechnung nach dem Look der Ebene, sonst saehe sie das Ergebnis des Projekts
        const ed = L.look.style && L.look.style.mode === 'ed' && this.edSyncObj, sv = ed ? [this.edTex, this.edOk, this.edSize] : null;
        if (ed) {
          this.edObjTex = this.edObjTex || {};
          if (!this.edObjTex[L.uid]) this.edObjTex[L.uid] = this.gl.createTexture();
          this.edTex = this.edObjTex[L.uid]; this.edOk = false; this.edSize = [0, 0];
          o2.edRequest = null; o2.edSync = this.edSyncObj;
        }
        try { obj = this.stageLook(R2, o2, A, { W, H, k, T: T2, time: o.time || 0, RW: ref[0], RH: ref[1], R: R2, noLayers: true }).f; }
        finally { if (sv) { this.edTex = sv[0]; this.edOk = sv[1]; this.edSize = sv[2]; } }
      }
      const under = root.DotObjDeco && this.objDeco ? this.objDeco(L, f, A, W, H, k, T2) : f;   // B2: Schatten, Kontur, Leuchtrand unter dem Objekt
      this.pass('objmix', d, { uTex: under, uObj: obj, uA: A, uBlend: root.DotData.BLEND_ID[L.blend] || 0, uOpacity: L.opacity });
      return d;
    };
    const layers0 = DE.layers;
    DE.layers = function (R, role, f, W, H, k, T, next) {
      const list = R.layers;
      const decoOnly = L => !!root.DotObjDeco && root.DotObjDeco.has(L);   // B2: Schatten/Kontur auch bei "Bleibt wie es ist"
      const own = L => (isOwnLayer(L) || decoOnly(L)) && L.opacity > 0 && this.LT[L.uid] && this.LT[L.uid].t[0];
      if (role !== 'top' || !list || !list.some(own)) return layers0.call(this, R, role, f, W, H, k, T, next);
      // Reihenfolge bleibt: gewoehnliche Ebenen als Lauf durch die alte Funktion, Ebenen mit eigenem Look einzeln
      const pp = [this.rt((T)('oP0'), W, H), this.rt((T)('oP1'), W, H)], nx = () => (f === pp[0] ? pp[1] : pp[0]);
      let run = [], n = 0;
      const flush = () => { if (run.length) f = layers0.call(this, Object.assign({}, R, { layers: run }), 'top', f, W, H, k, T, nx); run = []; };
      for (const L of list) {
        if (!L.on || L.role !== 'top' || L.opacity <= 0) continue;
        if (own(L) && n < OWN_MAX) { flush(); const d = nx(); f = this.objRender(R, L, f, d, W, H, k, T); n++; }
        else {
          if (own(L) && !this._ownWarn) { this._ownWarn = true; console.warn('Peppermoth: mehr als ' + OWN_MAX + ' Ebenen mit eigenem Look, die weiteren rendern ohne eigenen Look'); }
          run.push(L);
        }
      }
      flush();
      return f;
    };
  }

  root.DotObjects = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof self !== 'undefined' ? self : this);
