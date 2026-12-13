/* ═══════════════════════════════════════════════════════════════════
   ANIMACIONES — que entrar en cualquier sitio no sea "seco".

   · Entrada suave de cada pantalla al cambiar (goTo)
   · Tarjetas del inicio entrando escalonadas
   · Barra de XP animada en la celebración de módulo: el número cuenta,
     la barra se llena y, si subes de nivel, destella y vuelve a empezar
   · Salto del contador de XP de arriba cada vez que sube

   Todo con CSS en app-extra.css. Respeta "reducir movimiento" del sistema.
═══════════════════════════════════════════════════════════════════ */
(function () {
  const reducir = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ── 1. Entrada de pantallas ──
  const _goTo = window.goTo;
  if (typeof _goTo === 'function') {
    window.goTo = function () {
      const r = _goTo.apply(this, arguments);
      if (!reducir) {
        requestAnimationFrame(() => {
          const act = document.querySelector('.screen.active');
          if (!act) return;
          act.classList.remove('fl-entra'); void act.offsetWidth; act.classList.add('fl-entra');
          if (act.id === 's-home') escalonarInicio(act);
        });
      }
      return r;
    };
  }

  function escalonarInicio(home) {
    const cont = home.querySelector('.home-inner') || home;
    [...cont.children].slice(0, 10).forEach((el, i) => {
      if (el.offsetParent === null) return;
      el.classList.remove('fl-stagger'); void el.offsetWidth;
      el.style.animationDelay = (i * 45) + 'ms';
      el.classList.add('fl-stagger');
    });
  }

  // ── 2. Barra de XP en la celebración ──
  const T = () => (typeof LEVEL_XP_THRESHOLDS !== 'undefined' ? LEVEL_XP_THRESHOLDS : null);
  function nivelDe(xp) {
    const t = T(); if (!t) return 1;
    let l = 1; for (let i = 0; i < t.length; i++) if (xp >= t[i]) l = i + 1;
    return l;
  }
  function tramo(l) {
    const t = T();
    const ini = t[l - 1] || 0, fin = t[l] != null ? t[l] : t[t.length - 1];
    return [ini, Math.max(fin, ini + 1)];
  }

  function pintarBarra(xpAntes, xpDespues) {
    const cel = document.getElementById('m-cel');
    if (!cel || !T()) return;
    let box = document.getElementById('fl-xpbar');
    if (!box) {
      box = document.createElement('div');
      box.id = 'fl-xpbar';
      box.className = 'fl-xpbar';
      box.innerHTML = `<div class="fl-xpbar-top"><span id="fl-xpbar-lvl"></span><span id="fl-xpbar-num"></span></div>
        <div class="fl-xpbar-track"><div class="fl-xpbar-fill" id="fl-xpbar-fill"></div></div>
        <div class="fl-xpbar-gain" id="fl-xpbar-gain"></div>
        <div class="fl-xpbar-nota" id="fl-xpbar-nota"></div>`;
      const stats = document.getElementById('cel-stats');
      (stats && stats.parentNode) ? stats.parentNode.insertBefore(box, stats.nextSibling) : cel.querySelector('.modal').appendChild(box);
    }
    const lvlEl = box.querySelector('#fl-xpbar-lvl'), numEl = box.querySelector('#fl-xpbar-num');
    const fill = box.querySelector('#fl-xpbar-fill'), gain = box.querySelector('#fl-xpbar-gain');
    const ganado = Math.max(0, xpDespues - xpAntes);
    gain.textContent = '+' + ganado.toLocaleString('es-ES') + ' XP';
    // Si la barra sube más que el XP del módulo (recompensa de nivel, cofres...),
    // se explica: que no parezca que dos números de la misma pantalla no cuadran.
    const nota = box.querySelector('#fl-xpbar-nota');
    const xpMod = parseInt(((document.getElementById('cel-xp') || {}).textContent || '').replace(/\D/g, ''), 10) || 0;
    nota.textContent = (xpMod && ganado > xpMod) ? '+' + xpMod + ' del módulo y +' + (ganado - xpMod) + ' de recompensas' : '';

    const dibuja = (xp) => {
      const l = nivelDe(xp), [a, b] = tramo(l);
      lvlEl.textContent = 'Nivel ' + l;
      numEl.textContent = Math.round(xp - a).toLocaleString('es-ES') + ' / ' + (b - a).toLocaleString('es-ES') + ' XP';
      fill.style.width = Math.min(100, Math.max(0, (xp - a) / (b - a) * 100)) + '%';
      return l;
    };

    let nivelPrevio = dibuja(xpAntes);
    if (reducir || ganado === 0) { dibuja(xpDespues); return; }
    const dur = Math.min(2200, 900 + ganado * 1.2), t0 = performance.now() + 450; // espera a que se abra la ventana
    const paso = (now) => {
      if (!document.body.contains(box)) return;
      const p = Math.min(1, Math.max(0, (now - t0) / dur));
      const e = 1 - Math.pow(1 - p, 3);
      const l = dibuja(xpAntes + (xpDespues - xpAntes) * e);
      if (l > nivelPrevio) {
        nivelPrevio = l;
        box.classList.remove('fl-xpbar-up'); void box.offsetWidth; box.classList.add('fl-xpbar-up');
        lvlEl.textContent = '¡Nivel ' + l + '!';
      }
      if (p < 1) requestAnimationFrame(paso);
    };
    requestAnimationFrame(paso);
    if (typeof SFX !== 'undefined' && SFX.xp) setTimeout(() => { try { SFX.xp(); } catch (e) {} }, 450);
  }

  const _complete = window.completeModule;
  if (typeof _complete === 'function') {
    window.completeModule = function () {
      const antes = S.xp || 0;
      const r = _complete.apply(this, arguments);
      // completeModule puede abrir la celebración con retraso (tras la pantalla
      // de nivel): se espera a que esté abierta para animar.
      let intentos = 0;
      const esperar = setInterval(() => {
        const cel = document.getElementById('m-cel');
        if ((cel && cel.classList.contains('open')) || ++intentos > 60) {
          clearInterval(esperar);
          try { pintarBarra(antes, S.xp || 0); } catch (e) {}
        }
      }, 150);
      return r;
    };
  }

  // ── 3. Salto del contador de XP de arriba ──
  function vigilarXP() {
    const el = document.getElementById('nav-xp');
    if (!el || el._flObs) return;
    let previo = parseInt((el.textContent || '').replace(/\D/g, ''), 10) || 0;
    el._flObs = new MutationObserver(() => {
      const ahora = parseInt((el.textContent || '').replace(/\D/g, ''), 10) || 0;
      if (ahora > previo && !reducir) {
        const pill = el.closest('.nav-pill') || el;
        pill.classList.remove('fl-xp-bump'); void pill.offsetWidth; pill.classList.add('fl-xp-bump');
      }
      previo = ahora;
    });
    el._flObs.observe(el, { childList: true, characterData: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', vigilarXP);
  else vigilarXP();
})();
