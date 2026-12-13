/* ═══════════════════════════════════════════════════════════════════
   NÓMINA CON IA — sube tu nómina y te la explicamos línea a línea.
   (Petición de Pablo, 1-nov-2026. Gratis: 3 de los 12 datos; Elite: todos.)

   Privacidad, por diseño:
   · El PDF o la foto se leen EN EL MÓVIL (pdf.js / Tesseract.js). El archivo
     no se sube a ningún sitio.
   · Antes de enviar el texto se borran DNI/NIE, nº de la Seguridad Social,
     IBAN, CIF, teléfonos y correos (FL_nominaLimpiar).
   · La IA (/api/nomina) solo extrae importes. Todas las cuentas y
     comprobaciones se hacen aquí, con DATOS_ESPANA y FL_irpfAnual: la IA no
     puede inventarse un resultado.
═══════════════════════════════════════════════════════════════════ */
(function () {
  const PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
  const PDFJS_WORKER = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  const TESS = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
  const GRATIS = 3;   // datos visibles sin Elite
  const eur = (n) => (n == null || !isFinite(n)) ? '—' : (n < 0 ? '−' : '') + Math.abs(n).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
  const eur0 = (n) => (n == null || !isFinite(n)) ? '—' : Math.round(n).toLocaleString('es-ES') + ' €';
  const pct = (n) => (n == null || !isFinite(n)) ? '—' : n.toLocaleString('es-ES', { maximumFractionDigits: 2 }) + ' %';
  const esElite = () => typeof isPremium === 'function' && isPremium();
  const masc = (c, t) => (typeof FL_mascota === 'function' ? FL_mascota(c, t) : '');

  /* ── Carga de librerías bajo demanda (solo si alguien usa esto) ── */
  const _cargadas = {};
  function cargar(src) {
    if (!_cargadas[src]) _cargadas[src] = new Promise((ok, ko) => {
      const s = document.createElement('script');
      s.src = src; s.async = true; s.onload = ok; s.onerror = () => ko(new Error('No se pudo cargar ' + src));
      document.head.appendChild(s);
    });
    return _cargadas[src];
  }

  /* ── Lectura del archivo, en el propio móvil ── */
  async function ocrImagen(fuente, progreso) {
    await cargar(TESS);
    const r = await window.Tesseract.recognize(fuente, 'spa', {
      logger: (m) => { if (m.status === 'recognizing text' && progreso) progreso(m.progress); },
    });
    return r.data.text || '';
  }

  async function leerPDF(file, progreso) {
    await cargar(PDFJS);
    const pdfjs = window.pdfjsLib;
    pdfjs.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;
    const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
    let texto = '';
    const paginas = Math.min(doc.numPages, 2);   // una nómina ocupa 1-2 páginas
    for (let p = 1; p <= paginas; p++) {
      const pag = await doc.getPage(p);
      const c = await pag.getTextContent();
      // Agrupa por líneas según la altura, para no mezclar columnas
      const lineas = {};
      c.items.forEach(it => { const y = Math.round(it.transform[5]); (lineas[y] = lineas[y] || []).push(it); });
      texto += Object.keys(lineas).sort((a, b) => b - a)
        .map(y => lineas[y].sort((a, b) => a.transform[4] - b.transform[4]).map(i => i.str).join(' ')).join('\n') + '\n';
    }
    // PDF escaneado (solo imagen, sin texto): se pinta y se lee con OCR
    if (texto.replace(/\s/g, '').length < 60) {
      const pag = await doc.getPage(1);
      const vp = pag.getViewport({ scale: 2.2 });
      const cv = document.createElement('canvas');
      cv.width = vp.width; cv.height = vp.height;
      await pag.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
      texto = await ocrImagen(cv, progreso);
    }
    return texto;
  }

  /* ── Quitar datos personales antes de enviar ── */
  function FL_nominaLimpiar(t) {
    return String(t)
      // Nombre y domicilio: lo que sigue a su etiqueta, hasta el final de la línea
      .replace(/\b(trabajador|trabajadora|empleado|empleada|nombre|apellidos|domicilio|direcci[oó]n|localidad)\b\s*:?[^\n]*/gi, '$1: [OCULTO]')
      // Nº de afiliación y código de cuenta de cotización: el resto de la línea.
      // (En la prueba del 1-nov el OCR leyó "28/12345678/2920" y la regla de
      // forma exacta no lo reconoció.)
      .replace(/\b(n[º°o.]?\s*(de\s*)?afiliaci[oó]n|afiliaci[oó]n|n\.?\s?s\.?\s?s\.?|c\.?\s?c\.?\s?c\.?|c[oó]d(igo)?\.?\s*cuenta\s*cotizaci[oó]n)\b[^\n]*/gi, '$1: [OCULTO]')
      // Cualquier número largo (10 cifras o más, con o sin separadores) que no
      // sea un importe: los importes llevan coma decimal y no llegan a 10 cifras.
      .replace(/\b\d[\d \/.-]{8,}\d\b/g, (m) => (m.replace(/\D/g, '').length >= 10 && !/,\d{2}$/.test(m)) ? '[NUM]' : m)
      .replace(/\b[A-Z]{2}\d{2}\s*\[NUM\]/g, '[IBAN]')   // "ES12 [NUM]": el principio de un IBAN mal leído
      .replace(/(?<!\[)\b(iban|cuenta\s+bancaria|n[º°]\s*(de\s*)?cuenta)\b[^\n]*/gi, '$1: [OCULTO]')
      .replace(/\bES\d{2}(?:[\s-]?\d{4}){5}\b/gi, '[IBAN]')
      .replace(/\b\d{4}[\s-]?\d{4}[\s-]?\d{2}[\s-]?\d{10}\b/g, '[CUENTA]')
      .replace(/\b[XYZ]?\d{7,8}[\s-]?[A-HJ-NP-TV-Z]\b/gi, '[DNI]')
      .replace(/\b[ABCDEFGHJKLMNPQRSUVW][\s-]?\d{7}[\s-]?[0-9A-J]\b/g, '[CIF]')
      .replace(/\b\d{2}[\s\/-]?\d{7,9}[\s\/-]?\d{2}\b/g, '[NSS]')
      .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[EMAIL]')
      .replace(/(?:\+34[\s-]?)?\b[6789]\d{2}[\s-]?\d{3}[\s-]?\d{3}\b/g, '[TEL]')
      .replace(/[ \t]+/g, ' ')
      .slice(0, 11000);
  }
  window.FL_nominaLimpiar = FL_nominaLimpiar;

  /* ── Las cuentas (todas aquí, ninguna en la IA) ── */
  function analizar(d) {
    const D = (typeof DATOS_ESPANA !== 'undefined') ? DATOS_ESPANA : {};
    const sumaDev = (d.devengos || []).reduce((a, x) => a + (x.importe || 0), 0);
    const bruto = d.total_devengado || sumaDev || null;
    const ssPartes = { 'Contingencias comunes': d.contingencias_comunes, 'MEI (equidad intergeneracional)': d.mei, 'Desempleo': d.desempleo, 'Formación profesional': d.formacion, 'Otras cotizaciones': d.otras_cotizaciones };
    let ss = Object.values(ssPartes).reduce((a, v) => a + (v || 0), 0);
    const neto = d.liquido != null ? d.liquido : (bruto != null && d.total_deducciones != null ? bruto - d.total_deducciones : null);
    const baseIRPF = d.base_irpf || bruto;
    const irpfPct = d.irpf_porcentaje != null ? d.irpf_porcentaje : (d.irpf_importe && baseIRPF ? d.irpf_importe / baseIRPF * 100 : null);
    const irpfImp = d.irpf_importe != null ? d.irpf_importe : (irpfPct != null && baseIRPF ? baseIRPF * irpfPct / 100 : null);
    // Si la nómina no desglosa la SS, sale de lo que sobra del total de
    // deducciones tras quitar el IRPF (calculado, no solo el que venga escrito:
    // antes, sin el importe del IRPF, la SS se inflaba con el IRPF entero).
    if (!ss && d.total_deducciones != null) ss = Math.max(0, d.total_deducciones - (irpfImp || 0) - (d.otras_deducciones || 0));
    const baseCot = d.base_cotizacion_cc || bruto;
    const ssPct = ss && baseCot ? ss / baseCot * 100 : null;

    // Sueldo anual: con pagas prorrateadas, 12 nóminas; sin prorratear, se
    // suman 2 pagas extra del tamaño del salario base (lo más habitual).
    const lineaBase = (d.devengos || []).find(x => /base/i.test(x.concepto));
    const salBase = lineaBase ? lineaBase.importe : bruto;
    const prorr = d.pagas_prorrateadas;
    const brutoAnual = bruto == null ? null : (prorr === false ? bruto * 12 + 2 * (salBase || 0) : bruto * 12);

    // ¿Cuadra? devengos − deducciones = líquido
    const totalDed = d.total_deducciones != null ? d.total_deducciones : (ss + (irpfImp || 0) + (d.otras_deducciones || 0));
    const descuadre = (bruto != null && neto != null) ? Math.round((bruto - totalDed - neto) * 100) / 100 : null;

    // ¿Te retienen bien? Lo que tocaría con la escala del IRPF de este año
    let irpfJusto = null, diferenciaAnual = null;
    if (brutoAnual && typeof FL_irpfAnual === 'function') {
      const I = FL_irpfAnual({ bruto: brutoAnual });
      irpfJusto = I.tipoEfectivo;
      if (irpfPct != null) diferenciaAnual = (irpfPct - irpfJusto) / 100 * brutoAnual;   // + devolución, − a pagar
    }
    const ssEsperado = (D.cotizacionSS || 0.065) * 100;
    // Empresa: contingencias comunes 23,60 + desempleo 5,50 + FOGASA 0,20 +
    // FP 0,60 + MEI 0,75 (2026) = 30,65 %, más accidentes según la actividad.
    const costeEmpresa = baseCot ? (bruto || 0) + baseCot * (D.cotizacionEmpresa || 0.3065) : null;
    const netoAnual = neto == null ? null : (prorr === false ? neto * 12 + 2 * (salBase || 0) * (1 - (irpfPct || 0) / 100) : neto * 12);
    return { bruto, neto, ss, ssPartes, ssPct, ssEsperado, irpfPct, irpfImp, baseCot, brutoAnual, netoAnual, prorr, descuadre, irpfJusto, diferenciaAnual, costeEmpresa, salBase };
  }

  /* ── Los 12 datos ── */
  function tarjetas(d, a) {
    const L = [];
    L.push({ i: '💶', t: 'Lo que te ingresan (neto)', v: eur(a.neto), x: 'Es el «líquido a percibir»: lo que llega a tu cuenta después de quitar Seguridad Social e IRPF.' });
    L.push({ i: '📈', t: 'Tu sueldo bruto del mes', v: eur(a.bruto), x: 'Todo lo que has ganado este mes antes de descuentos («total devengado»). Es la cifra que se negocia con la empresa.' });
    L.push({ i: '🧾', t: 'IRPF que te retienen', v: pct(a.irpfPct), s: a.irpfImp != null ? eur(a.irpfImp) + ' este mes' : '', x: 'La retención es un adelanto del impuesto de la renta. Si te retienen de más, te lo devuelven en la declaración; si es de menos, te toca pagar.' });
    const ssDesg = Object.entries(a.ssPartes).filter(([, v]) => v).map(([k, v]) => k + ': ' + eur(v)).join(' · ');
    const ssOk = a.ssPct == null ? '' : Math.abs(a.ssPct - a.ssEsperado) <= 0.2
      ? '✅ Cuadra con el ' + pct(a.ssEsperado) + ' de un contrato indefinido.'
      : '⚠️ Esperaba un ' + pct(a.ssEsperado) + ' (contrato indefinido). Con contrato temporal es algo más (el desempleo sube al 1,60 %). Si no es tu caso, pregunta en la empresa.';
    L.push({ i: '🏛️', t: 'Lo que pagas a la Seguridad Social', v: eur(a.ss), s: pct(a.ssPct) + ' de tu base de cotización', x: (ssDesg ? ssDesg + '. ' : '') + ssOk + ' Esto financia tu futura pensión, el paro y las bajas.' });
    L.push({ i: '🧩', t: 'De qué está hecho tu sueldo', lista: (d.devengos || []).map(x => [x.concepto, eur(x.importe)]), x: 'El salario base lo fija el convenio para tu categoría. Los complementos (antigüedad, pluses, horas extra) se suman encima.' });
    L.push({ i: '✅', t: '¿Cuadra tu nómina?', v: a.descuadre == null ? '—' : Math.abs(a.descuadre) <= 1 ? 'Sí, cuadra' : 'Descuadre de ' + eur(Math.abs(a.descuadre)),
      x: a.descuadre == null ? 'Faltan importes para comprobarlo.' : Math.abs(a.descuadre) <= 1 ? 'Bruto − deducciones = neto, al céntimo. Las cuentas de tu nómina son correctas.' : 'Bruto − deducciones no da el neto. Puede ser un error de lectura de la foto: compruébalo con el papel antes de reclamar.' });
    let ret = '—', retx = 'No hay datos suficientes para estimarlo.';
    if (a.irpfJusto != null && a.irpfPct != null) {
      const dif = a.diferenciaAnual;
      ret = Math.abs(dif) < 150 ? 'Bien ajustado' : dif > 0 ? 'Te retienen de más' : 'Te retienen de menos';
      retx = 'Con tu sueldo, el IRPF que te correspondería ronda el ' + pct(Math.round(a.irpfJusto * 10) / 10) + ' (te retienen un ' + pct(a.irpfPct) + '). ' +
        (Math.abs(dif) < 150 ? 'En la renta no deberías tener sorpresas.' : dif > 0 ? 'En la declaración podrían devolverte unos ' + eur0(dif) + '.' : 'En la declaración podría tocarte pagar unos ' + eur0(-dif) + '. Si quieres evitarlo, puedes pedir a la empresa que te suba la retención (modelo 145).') +
        ' Es una estimación para una persona sin hijos y con la escala autonómica media: tu caso real puede variar.';
    }
    L.push({ i: '🎯', t: '¿Te retienen bien?', v: ret, x: retx });
    L.push({ i: '📆', t: 'Tu sueldo bruto al año', v: eur0(a.brutoAnual), x: a.prorr === false ? 'Sin prorrata: 12 nóminas más 2 pagas extra (calculadas con tu salario base, lo más habitual).' : a.prorr ? 'Tus pagas extra van prorrateadas en cada nómina: 12 nóminas iguales.' : 'No se ve si las pagas extra van prorrateadas; se calcula como 12 nóminas iguales.' });
    L.push({ i: '💰', t: 'Tu neto al año (aprox.)', v: eur0(a.netoAnual), x: 'Lo que te llega al año sumando todas las nóminas' + (a.prorr === false ? ' y las pagas extra' : '') + '. Úsalo para planificar tu ahorro.' });
    L.push({ i: '🏢', t: 'Lo que le cuestas a tu empresa', v: eur0(a.costeEmpresa) + '/mes', x: 'Además de tu bruto, la empresa paga a la Seguridad Social alrededor de un 31 % de tu base de cotización (contingencias comunes, desempleo, FOGASA, formación y MEI, más accidentes según la actividad). Es una estimación.' });
    const cat = [d.categoria && 'Categoría: ' + d.categoria, d.grupo_cotizacion && 'Grupo de cotización: ' + d.grupo_cotizacion, d.convenio && 'Convenio: ' + d.convenio, d.antiguedad && 'Antigüedad: ' + d.antiguedad].filter(Boolean);
    L.push({ i: '🗂️', t: 'Tu categoría y convenio', lista: cat.map(c => [c, '']), x: 'Tu convenio fija el salario mínimo de tu categoría, las pagas extra y los pluses. Si cobras por debajo de lo que marca, puedes reclamarlo. El grupo de cotización (del 1 al 11) depende de tu puesto.' });
    const ahorro = a.neto ? a.neto * 0.2 : null, colchon = a.neto ? a.neto * 0.8 * 6 : null;
    L.push({ i: '🚀', t: 'Qué hacer con tu sueldo', v: ahorro ? eur0(ahorro) + '/mes' : '—', s: 'para ahorrar e invertir (el 20 %)', x: ahorro ? 'Aparta ' + eur0(ahorro) + ' el mismo día que cobras. Antes de invertir, completa un fondo de emergencia de unos ' + eur0(colchon) + ' (6 meses de gastos, como en la calculadora del fondo de emergencia).' : '', accion: true });
    return L;
  }

  /* ── Sesión: token de acceso, renovándolo si hace falta ── */
  async function tokenSesion(renovar) {
    try {
      const sb = getSB();
      let s = (await sb.auth.getSession()).data.session;
      if (!s || renovar) { const r = await sb.auth.refreshSession(); s = (r && r.data && r.data.session) || s; }
      return (s && s.access_token) || '';
    } catch (e) { return ''; }
  }
  window.FL_tokenSesion = tokenSesion;

  /* ── Pantalla ── */
  function abrir() {
    document.getElementById('fl-nomina')?.remove();
    const div = document.createElement('div');
    div.id = 'fl-nomina';
    div.className = 'fl-nom';
    div.innerHTML = `<div class="fl-nom-caja" role="dialog" aria-modal="true" aria-label="Analiza tu nómina">
      <button class="fl-nom-x" aria-label="Cerrar">✕</button>
      <div class="fl-nom-cuerpo"></div></div>`;
    document.body.appendChild(div);
    div.querySelector('.fl-nom-x').onclick = () => div.remove();
    pintarInicio(div.querySelector('.fl-nom-cuerpo'));
    if (typeof FL_track === 'function') FL_track('nomina_abierta');
  }

  function pintarInicio(c) {
    const previas = (S._nominas || []).slice(-3).reverse();
    c.innerHTML = `
      <div class="fl-nom-cab">${masc('feliz', 84)}<div class="fl-nom-tit">Analiza tu nómina</div>
      <div class="fl-nom-sub">Sube el PDF o hazle una foto y te la explico línea a línea: qué cobras, qué te quitan y si te retienen bien.</div></div>
      <div class="fl-nom-botones">
        <label class="btn btn-primary btn-block fl-nom-subir">📄 Subir PDF o foto<input type="file" accept="application/pdf,image/*" hidden></label>
        <label class="btn btn-ghost btn-block fl-nom-subir">📷 Hacer una foto<input type="file" accept="image/*" capture="environment" hidden></label>
      </div>
      <div class="fl-nom-priv">🔒 <b>El archivo de tu nómina no sale de tu móvil.</b> La leemos aquí mismo y, antes de enviar nada, borramos tu DNI, tu número de la Seguridad Social, tu cuenta bancaria y el CIF de la empresa. Solo se envía el texto con los conceptos e importes (a nuestro servidor y a Groq, el proveedor de IA que los extrae) y guardamos los datos de tus últimas 12 nóminas en tu cuenta; se borran si borras tu cuenta. Ver Privacidad.</div>
      <div class="fl-nom-plan">${esElite() ? '👑 Elite: verás los 12 datos.' : '🎁 Gratis: verás 3 de los 12 datos. Con Elite, los 12, incluido si cuadra tu nómina y si te retienen bien.'}</div>
      ${previas.length ? '<div class="fl-nom-prev-t">Tus análisis anteriores</div>' + previas.map((p, i) => `<button class="fl-nom-prev" data-i="${(S._nominas.length - 1) - i}">📄 ${String(p.datos.periodo || 'Nómina').replace(/[<>&"'`]/g, '')} · neto ${eur(p.analisis && p.analisis.neto)}</button>`).join('') : ''}`;
    c.querySelectorAll('input[type=file]').forEach(inp => inp.onchange = () => { if (inp.files && inp.files[0]) procesar(c, inp.files[0]); });
    c.querySelectorAll('.fl-nom-prev').forEach(b => b.onclick = () => { const n = S._nominas[+b.dataset.i]; pintarResultado(c, n.datos, analizar(n.datos), null); });
  }

  function pintarPaso(c, txt, progreso) {
    c.innerHTML = `<div class="fl-nom-cab">${masc('pensando', 84)}<div class="fl-nom-tit">Un momento…</div>
      <div class="fl-nom-sub fl-nom-paso"></div>
      <div class="fl-nom-barra"><span style="width:${Math.round((progreso || 0) * 100)}%"></span></div></div>`;
    c.querySelector('.fl-nom-paso').textContent = txt;
  }

  function pintarError(c, txt) {
    c.innerHTML = `<div class="fl-nom-cab">${masc('triste', 84)}<div class="fl-nom-tit">Vaya…</div><div class="fl-nom-sub fl-nom-err"></div>
      <button class="btn btn-primary btn-block" style="margin-top:16px">Volver a intentarlo</button></div>`;
    c.querySelector('.fl-nom-err').textContent = txt;
    c.querySelector('button').onclick = () => pintarInicio(c);
  }

  async function procesar(c, file) {
    if (!(typeof getSBUser === 'function' && getSBUser())) {
      pintarError(c, 'Para analizar tu nómina necesitas una cuenta gratis: así guardamos tus análisis y evitamos abusos. Créala con el botón «☁️ Guardar» de arriba.');
      if (typeof sbShowAuthModal === 'function') setTimeout(() => sbShowAuthModal('login'), 600);
      return;
    }
    if (file.size > 15 * 1024 * 1024) { pintarError(c, 'El archivo es demasiado grande (máximo 15 MB).'); return; }
    try {
      pintarPaso(c, '📖 Leyendo tu nómina en el móvil…', 0.05);
      const esPDF = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
      const bruto = esPDF
        ? await leerPDF(file, p => pintarPaso(c, '🔎 Leyendo la imagen del PDF…', 0.1 + p * 0.5))
        : await ocrImagen(file, p => pintarPaso(c, '🔎 Leyendo la foto…', 0.1 + p * 0.5));
      pintarPaso(c, '🧹 Borrando tus datos personales…', 0.65);
      const limpio = FL_nominaLimpiar(bruto);
      if (limpio.replace(/\s/g, '').length < 60) { pintarError(c, 'No he podido leer texto. Prueba con el PDF que te da la empresa o con una foto recta, con buena luz y sin sombras.'); return; }
      pintarPaso(c, '🤖 Sacando los importes…', 0.8);
      // Si no hay token o el servidor lo rechaza (sesión caducada), se renueva
      // la sesión y se intenta una vez más.
      const enviar = async (renovar) => fetch(FL_API + '/api/nomina', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + await tokenSesion(renovar) },
        body: JSON.stringify({ texto: limpio }),
        signal: AbortSignal.timeout(30000),
      });
      let res = await enviar(false);
      if (res.status === 401) res = await enviar(true);
      const j = await res.json().catch(() => ({}));
      if (!res.ok || !j.datos) {
        pintarError(c, (j.text || 'No he podido analizar la nómina ahora. Inténtalo en un momento.') + (j.motivo ? ' (código: ' + j.motivo + ')' : ''));
        return;
      }
      const a = analizar(j.datos);
      if (a.bruto == null && a.neto == null) { pintarError(c, 'No he encontrado los importes. ¿Seguro que es una nómina? Prueba con el PDF o con una foto más nítida.'); return; }
      if (!Array.isArray(S._nominas)) S._nominas = [];
      S._nominas.push({ fecha: new Date().toISOString(), datos: j.datos, analisis: { neto: a.neto, bruto: a.bruto } });
      if (S._nominas.length > 12) S._nominas.shift();
      if (typeof saveState === 'function') saveState();
      if (typeof FL_track === 'function') FL_track('nomina_analizada');
      if (typeof FL_misionEv === 'function') FL_misionEv('nomina');
      pintarResultado(c, j.datos, a, j.restantes);
    } catch (e) {
      pintarError(c, navigator.onLine ? 'Algo ha fallado al leer el archivo. Prueba con otro formato (PDF o foto).' : 'Sin conexión. Vuelve a intentarlo cuando tengas internet.');
    }
  }

  function pintarResultado(c, d, a, restantes) {
    const elite = esElite();
    const L = tarjetas(d, a);
    c.innerHTML = `<div class="fl-nom-cab fl-nom-cab-res">${masc('feliz', 64)}<div><div class="fl-nom-tit">Tu nómina${d.periodo ? ' de ' + String(d.periodo).replace(/[<>]/g, '') : ''}</div>
      <div class="fl-nom-sub">${elite ? 'Aquí tienes los 12 datos.' : 'Aquí tienes 3 de los 12 datos.'}${restantes != null ? ' Te quedan ' + restantes + ' análisis hoy.' : ''}</div></div></div>
      <div class="fl-nom-lista"></div>
      <button class="btn btn-ghost btn-block fl-nom-otra">📄 Analizar otra nómina</button>
      <div class="fl-nom-nota">Lectura automática: si algún importe no coincide con tu papel, puede ser un error al leer la foto. No es asesoramiento laboral ni fiscal.</div>`;
    const lista = c.querySelector('.fl-nom-lista');
    L.forEach((t, i) => {
      const bloq = !elite && i >= GRATIS;
      // Bloqueado: el valor real no llega a la página (solo un relleno difuminado)
      if (bloq) t = { ...t, v: t.v ? '•••• €' : t.v, s: t.s ? '••••••••' : t.s, x: 'Desbloquéalo con Elite para ver este dato y su explicación.', lista: t.lista ? t.lista.map(() => ['••••••', '•••']) : t.lista };
      const el = document.createElement('div');
      el.className = 'fl-nom-dato' + (bloq ? ' bloq' : '');
      el.style.animationDelay = (i * 60) + 'ms';
      el.innerHTML = `<div class="fl-nom-dato-cab"><span class="fl-nom-dato-i">${t.i}</span><span class="fl-nom-dato-t"></span><span class="fl-nom-dato-n">${i + 1}/12</span></div>
        ${t.v ? '<div class="fl-nom-dato-v"></div>' : ''}${t.s ? '<div class="fl-nom-dato-s"></div>' : ''}
        ${t.lista ? '<div class="fl-nom-dato-l">' + (t.lista.length ? '' : '<div>No aparece en tu nómina.</div>') + '</div>' : ''}
        <div class="fl-nom-dato-x"></div>
        ${t.accion && !bloq ? '<button class="btn btn-primary btn-sm fl-nom-usar">💰 Usar mi neto en Mi Dinero Real</button>' : ''}
        ${bloq ? '<button class="fl-nom-candado">🔒 Desbloquear con Elite</button>' : ''}`;
      el.querySelector('.fl-nom-dato-t').textContent = t.t;
      if (t.v) el.querySelector('.fl-nom-dato-v').textContent = t.v;
      if (t.s) el.querySelector('.fl-nom-dato-s').textContent = t.s;
      el.querySelector('.fl-nom-dato-x').textContent = t.x || '';
      const l = el.querySelector('.fl-nom-dato-l');
      if (l) (t.lista || []).forEach(([k, v]) => { const r = document.createElement('div'); r.innerHTML = '<span></span><b></b>'; r.firstChild.textContent = k; r.lastChild.textContent = v; l.appendChild(r); });
      lista.appendChild(el);
    });
    c.querySelectorAll('.fl-nom-candado').forEach(b => b.onclick = () => { if (typeof PM_showPaywall === 'function') PM_showPaywall('nomina'); });
    c.querySelector('.fl-nom-otra').onclick = () => pintarInicio(c);
    const usar = c.querySelector('.fl-nom-usar');
    if (usar) usar.onclick = () => {
      document.getElementById('fl-nomina')?.remove();
      if (typeof goTo === 'function') goTo('realmoney');
      setTimeout(() => {
        const inp = document.getElementById('rm-income');
        if (inp && a.neto) { inp.value = Math.round(a.neto); if (typeof _rmUpdate === 'function') _rmUpdate(); }
        if (typeof FL_rmApuntar === 'function') FL_rmApuntar();
        if (typeof toast === 'function') toast('💰 Neto apuntado', 'Rellena tus gastos y guarda el mes', 't-success');
      }, 500);
    };
    if (typeof SFX !== 'undefined' && SFX.achievement) SFX.achievement();
  }

  window.FL_nomina = { abrir, analizar, limpiar: FL_nominaLimpiar };
  window.FL_abrirNomina = abrir;
})();
