/* meteo-overlay : effets météo PAR-DESSUS le tableau de bord (les clics passent au travers).
   Carte : { type: custom:meteo-overlay, entity: weather.xxx, intensite: 1, test: fog } */
const EFFETS = {
  sunny: { sun: 1 }, 'clear-night': { stars: 90 }, partlycloudy: { clouds: 5, sun: 0.6 }, cloudy: { clouds: 11 },
  windy: { clouds: 5 }, 'windy-variant': { clouds: 9 },
  fog: { fog: 1 }, rainy: { rain: 130 }, pouring: { rain: 260 },
  snowy: { snow: 120 }, 'snowy-rainy': { snow: 60, rain: 70 }, hail: { hail: 70 },
  lightning: { flash: 1 }, 'lightning-rainy': { rain: 200, flash: 1 },
};

class MeteoOverlay extends HTMLElement {
  setConfig(config) { this._config = config || {}; this._etat = null; this._maj(); }
  set hass(hass) { this._hass = hass; this._maj(); }
  getCardSize() { return 0; }
  getGridOptions() { return { rows: 1, columns: 3 }; }

  connectedCallback() {
    this.style.display = 'block';
    this._visibilite = () => (document.hidden ? this._stop() : this._start());
    this._taille = () => this._redim();
    document.addEventListener('visibilitychange', this._visibilite);
    window.addEventListener('resize', this._taille);
    this._etat = null;
    this._maj();
  }

  disconnectedCallback() {
    document.removeEventListener('visibilitychange', this._visibilite);
    window.removeEventListener('resize', this._taille);
    this._stop();
    this._canvas?.remove();
    this._canvas = null;
  }

  _entite() {
    if (this._config.entity) return this._config.entity;
    const meteo = Object.keys(this._hass.states).filter((id) => id.startsWith('weather.'));
    return meteo.find((id) => /france/i.test(this._hass.states[id].attributes.attribution || '')) || meteo[0];
  }

  _maj() {
    if (!this.isConnected || !this._config) return;
    const etat = this._config.test || (this._hass && this._hass.states[this._entite()]?.state);
    const nuit = this._hass?.states['sun.sun']?.state === 'below_horizon';
    const cle = `${etat}|${nuit}`;
    if (!etat || cle === this._etat) return;
    this._etat = cle;
    this._effet = EFFETS[etat];
    // La nuit, pas de soleil : des étoiles à la place
    if (nuit && this._effet?.sun) this._effet = { ...this._effet, sun: 0, stars: etat === 'sunny' ? 90 : 40 };
    if (!this._effet) { this._stop(); this._canvas?.remove(); this._canvas = null; return; }
    if (!this._canvas) {
      this._canvas = document.createElement('canvas');
      this._canvas.style.cssText = 'position:fixed;left:0;top:0;width:100vw;height:100vh;pointer-events:none;z-index:6';
      document.body.appendChild(this._canvas);
    }
    this._redim();
    this._start();
  }

  _redim() {
    if (!this._canvas || !this._effet) return;
    this._l = this._canvas.width = window.innerWidth;
    this._h = this._canvas.height = window.innerHeight;
    const k = (this._config.intensite ?? 1) * Math.min(1.5, Math.max(0.4, (this._l * this._h) / (1280 * 800)));
    const creer = (n, f) => Array.from({ length: Math.round((n || 0) * k) }, f);
    const hasard = (a, b) => a + Math.random() * (b - a);
    const point = () => ({ x: hasard(0, this._l), y: hasard(0, this._h), z: hasard(0.35, 1), p: hasard(0, 6.28) });
    this._pluie = creer(this._effet.rain, point);
    this._neige = creer(this._effet.snow, point);
    this._grele = creer(this._effet.hail, point);
    // Nappes de brume : une seule image floue, réutilisée (léger pour la tablette)
    this._brume = [];
    if (this._effet.fog) {
      const s = document.createElement('canvas');
      s.width = 256; s.height = 256;
      const c = s.getContext('2d');
      const g = c.createRadialGradient(128, 128, 0, 128, 128, 128);
      g.addColorStop(0, 'rgba(225,235,245,0.55)');
      g.addColorStop(0.55, 'rgba(225,235,245,0.2)');
      g.addColorStop(1, 'rgba(225,235,245,0)');
      c.fillStyle = g; c.fillRect(0, 0, 256, 256);
      this._sprite = s;
      this._brume = Array.from({ length: 16 }, (_, i) => ({
        x: hasard(0, this._l), y: this._h * (0.12 + 0.8 * Math.random()),
        w: this._l * hasard(0.35, 0.75), h: this._h * hasard(0.09, 0.24),
        v: hasard(8, 30) * (i % 4 ? 1 : -1), a: hasard(0.25, 0.6) * Math.min(1.4, this._config.intensite ?? 1),
      }));
    }
    this._eclair = 0;
    this._etoiles = creer(this._effet.stars, point);
    this._filante = null;
    this._nuages = [];
    if (this._effet.clouds) {
      // Un nuage = plusieurs boules floues, dessiné une fois puis déplacé
      const s = document.createElement('canvas');
      s.width = 400; s.height = 200;
      const c = s.getContext('2d');
      for (const [x, y, r] of [[110, 125, 70], [175, 95, 85], [245, 105, 80], [300, 130, 62], [200, 135, 65]]) {
        const g = c.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, 'rgba(215,228,245,0.7)');
        g.addColorStop(0.65, 'rgba(215,228,245,0.3)');
        g.addColorStop(1, 'rgba(215,228,245,0)');
        c.fillStyle = g; c.fillRect(x - r, y - r, 2 * r, 2 * r);
      }
      this._nuage = s;
      const n = this._effet.clouds;
      this._nuages = Array.from({ length: n }, (_, i) => {
        const w = this._l * hasard(0.25, 0.5);
        return { x: (this._l * (i + Math.random())) / n, y: this._h * hasard(-0.02, n > 6 ? 0.75 : 0.45), w,
          v: hasard(6, 18), a: hasard(0.25, 0.45) * Math.min(1.4, this._config.intensite ?? 1) };
      });
    }
  }

  _start() {
    if (this._raf || !this._canvas || document.hidden) return;
    let avant = performance.now();
    const boucle = (t) => {
      this._raf = requestAnimationFrame(boucle);
      const dt = (t - avant) / 1000;
      if (dt < 1 / 31) return; // 30 images par seconde suffisent
      avant = t;
      this._dessiner(Math.min(dt, 0.1), t / 1000);
    };
    this._raf = requestAnimationFrame(boucle);
  }

  _stop() { cancelAnimationFrame(this._raf); this._raf = null; }

  _soleil(c, t) {
    const f = this._effet.sun * Math.min(1.4, this._config.intensite ?? 1);
    const x = this._l * 0.92, y = -20, R = Math.hypot(this._l, this._h) * 0.75;
    const halo = c.createRadialGradient(x, y, 0, x, y, R * (0.55 + 0.03 * Math.sin(t * 0.8)));
    halo.addColorStop(0, `rgba(255,220,130,${0.55 * f})`);
    halo.addColorStop(0.25, `rgba(255,190,80,${0.18 * f})`);
    halo.addColorStop(1, 'rgba(255,180,60,0)');
    c.fillStyle = halo; c.fillRect(0, 0, this._l, this._h);
    for (let i = 0; i < 6; i++) {
      const a = 1.75 + i * 0.24 + 0.06 * Math.sin(t * 0.35 + i * 2);
      const rayon = c.createRadialGradient(x, y, 0, x, y, R);
      rayon.addColorStop(0, `rgba(255,225,150,${(0.14 + 0.06 * Math.sin(t * 0.7 + i)) * f})`);
      rayon.addColorStop(1, 'rgba(255,225,150,0)');
      c.fillStyle = rayon;
      c.beginPath(); c.moveTo(x, y); c.arc(x, y, R, a, a + 0.09); c.fill();
    }
  }

  _ciel(c, dt, t) {
    for (const e of this._etoiles) {
      c.fillStyle = `rgba(255,248,225,${(0.25 + 0.65 * Math.abs(Math.sin(t * (0.4 + e.z) + e.p))) * e.z})`;
      c.beginPath(); c.arc(e.x, e.y, 0.6 + 1.4 * e.z, 0, 6.29); c.fill();
    }
    // Une étoile filante de temps en temps
    if (!this._filante && Math.random() < dt / 9) {
      this._filante = { x: this._l * (0.2 + 0.7 * Math.random()), y: this._h * 0.3 * Math.random(), vie: 1 };
    }
    const f = this._filante;
    if (!f) return;
    f.x -= 520 * dt; f.y += 230 * dt; f.vie -= dt;
    c.strokeStyle = `rgba(255,255,255,${Math.max(0, f.vie)})`;
    c.lineWidth = 2;
    c.beginPath(); c.moveTo(f.x, f.y); c.lineTo(f.x + 90, f.y - 40); c.stroke();
    if (f.vie <= 0) this._filante = null;
  }

  _dessiner(dt, t) {
    const c = this._canvas.getContext('2d'), L = this._l, H = this._h;
    c.clearRect(0, 0, L, H);
    for (const b of this._brume) {
      b.x += b.v * dt;
      if (b.x > L + b.w / 2) b.x = -b.w / 2;
      if (b.x < -b.w / 2) b.x = L + b.w / 2;
      c.globalAlpha = b.a;
      c.drawImage(this._sprite, b.x - b.w / 2, b.y - b.h / 2, b.w, b.h);
    }
    for (const n of this._nuages) {
      n.x += n.v * dt;
      if (n.x > L + n.w / 2) n.x = -n.w / 2;
      c.globalAlpha = n.a;
      c.drawImage(this._nuage, n.x - n.w / 2, n.y - n.w / 4, n.w, n.w / 2);
    }
    c.globalAlpha = 1;
    c.lineCap = 'round';
    if (this._effet.sun) this._soleil(c, t);
    if (this._etoiles.length) this._ciel(c, dt, t);
    for (const g of this._pluie) {
      g.y += (500 + 600 * g.z) * dt; g.x -= 90 * g.z * dt;
      if (g.y > H) { g.y = -30; g.x = Math.random() * (L + 100); }
      c.strokeStyle = `rgba(200,225,255,${0.2 + 0.4 * g.z})`;
      c.lineWidth = 0.6 + g.z;
      c.beginPath(); c.moveTo(g.x, g.y); c.lineTo(g.x + 3 * g.z, g.y - 20 * g.z); c.stroke();
    }
    for (const f of this._neige) {
      f.y += (25 + 60 * f.z) * dt; f.x += Math.sin(t + f.p) * 18 * dt;
      if (f.y > H) { f.y = -6; f.x = Math.random() * L; }
      c.fillStyle = `rgba(255,255,255,${0.35 + 0.55 * f.z})`;
      c.beginPath(); c.arc(f.x, f.y, 1 + 2.8 * f.z, 0, 6.29); c.fill();
    }
    for (const g of this._grele) {
      g.y += (400 + 500 * g.z) * dt;
      if (g.y > H) { g.y = -6; g.x = Math.random() * L; }
      c.fillStyle = 'rgba(235,245,255,0.8)';
      c.beginPath(); c.arc(g.x, g.y, 1 + 2 * g.z, 0, 6.29); c.fill();
    }
    if (this._effet.flash) {
      if (Math.random() < dt / 7) this._eclair = 0.35;
      if (this._eclair > 0.01) {
        c.fillStyle = `rgba(220,230,255,${this._eclair})`; c.fillRect(0, 0, L, H);
        this._eclair *= 0.8;
      }
    }
  }
}
customElements.define('meteo-overlay', MeteoOverlay);
window.customCards = window.customCards || [];
window.customCards.push({ type: 'meteo-overlay', name: 'Météo animée', description: 'Soleil, étoiles, nuages, brouillard, pluie, neige par-dessus le tableau' });
