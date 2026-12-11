/* FotoDoc – Módulo 1, parte 1: captura com guias, linha das pupilas,
   identificação do aparelho e nomeação automática.
   Tudo roda no próprio aparelho. Nenhum envio para a internet. */
'use strict';

/* ---------- Incidências ---------- */
// lado: 'D' = o paciente mostra o lado direito do rosto (nariz aponta para a direita da foto).
const VIEWS = [
  { id: 'frontal-PPO',  nome: 'Frontal PPO',   dica: 'Olhar em frente (posição primária)', tipo: 'frente', iris: 0 },
  { id: 'supraversao',  nome: 'Supraversão',   dica: 'Olhar para cima, sem levantar o queixo', tipo: 'frente', iris: -7 },
  { id: 'infraversao',  nome: 'Infraversão',   dica: 'Olhar para baixo, sem abaixar o queixo', tipo: 'frente', iris: 7 },
  { id: 'olhos-fechados', nome: 'Olhos fechados', dica: 'Fechar os olhos sem apertar', tipo: 'fechado' },
  { id: 'obliqua-D',    nome: 'Oblíqua 3/4 D', dica: 'Lado direito do paciente, giro de 45°', tipo: 'obliqua', lado: 'D' },
  { id: 'obliqua-E',    nome: 'Oblíqua 3/4 E', dica: 'Lado esquerdo do paciente, giro de 45°', tipo: 'obliqua', lado: 'E' },
  { id: 'perfil-D',     nome: 'Perfil D',      dica: 'Lado direito do paciente, giro de 90°', tipo: 'perfil', lado: 'D' },
  { id: 'perfil-E',     nome: 'Perfil E',      dica: 'Lado esquerdo do paciente, giro de 90°', tipo: 'perfil', lado: 'E' },
];
const Y_LINHA = 175; // altura da linha de referência no desenho (0–400)

/* ---------- Funções puras (testáveis) ---------- */
function limparCodigo(s) {
  return String(s || '').toUpperCase().normalize('NFD').replace(/[^A-Z0-9-]/g, '').slice(0, 20);
}
// Exigir pelo menos um número reduz o risco de alguém digitar um nome.
function codigoValido(c) { return /^[A-Z0-9-]{3,20}$/.test(c) && /\d/.test(c); }

function dataLocal(d) {
  const z = n => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate());
}
function nomeArquivo(codigo, data, viewId, n) {
  return codigo + '_' + data + '_' + viewId + (n > 1 ? '_' + n : '') + '.jpg';
}

// Lê o que o navegador informa. O Safari não diz o modelo exato do iPhone.
function infoAparelho(nav, scr, extra) {
  const ua = nav.userAgent || '';
  const ios = ua.match(/OS (\d+)[_.](\d+)(?:[_.](\d+))? like Mac OS X/);
  const saf = ua.match(/Version\/([\d.]+).*Safari/);
  return {
    nomeManual: extra.nomeManual || '(não informado)',
    sistema: ios ? 'iOS ' + ios.slice(1).filter(Boolean).join('.') : (nav.platform || 'desconhecido'),
    navegador: saf ? 'Safari ' + saf[1] : (/CriOS/.test(ua) ? 'Chrome iOS' : 'outro'),
    tela: scr.width + 'x' + scr.height + ' @' + (extra.dpr || 1) + 'x',
    camera: extra.cameraLabel || '(sem nome)',
    resolucaoCamera: extra.res || '(desconhecida)',
    appInstalado: !!extra.standalone,
  };
}
function textoAparelho(i) {
  return 'Aparelho: ' + i.nomeManual + '\nSistema: ' + i.sistema + '\nNavegador: ' + i.navegador +
    '\nTela: ' + i.tela + '\nCâmera: ' + i.camera + '\nResolução: ' + i.resolucaoCamera +
    '\nApp instalado: ' + (i.appInstalado ? 'sim' : 'não');
}

// Grava um comentário de texto dentro do próprio JPEG (segmento COM),
// para que a identificação do aparelho vá junto com a foto.
function inserirComentarioJPEG(bytes, texto) {
  if (bytes[0] !== 0xFF || bytes[1] !== 0xD8) return bytes;
  const t = new TextEncoder().encode(texto).slice(0, 65000);
  const len = t.length + 2;
  const out = new Uint8Array(bytes.length + t.length + 4);
  out.set([0xFF, 0xD8, 0xFF, 0xFE, len >> 8, len & 0xFF], 0);
  out.set(t, 6);
  out.set(bytes.subarray(2), 6 + t.length);
  return out;
}

/* ---------- Desenho das guias (SVG 300x400) ---------- */
function svgGuia(v) {
  const L = Y_LINHA;
  let g = '', txt = '';
  const rotulo = (v.tipo === 'frente' || v.tipo === 'fechado') ? 'linha das pupilas' : 'linha do canto lateral';
  const linha = `<line class="ln" x1="0" y1="${L}" x2="300" y2="${L}"/>` +
    `<text class="lnt" x="6" y="${L - 5}">${rotulo}</text>`;
  if (v.tipo === 'frente' || v.tipo === 'fechado') {
    g += `<ellipse class="g" cx="150" cy="200" rx="95" ry="135"/>`;
    g += `<line class="mid" x1="150" y1="40" x2="150" y2="360"/>`;
    for (const cx of [110, 190]) {
      if (v.tipo === 'fechado') g += `<path class="g" d="M${cx - 24} ${L} Q${cx} ${L + 12} ${cx + 24} ${L}"/>`;
      else g += `<ellipse class="g" cx="${cx}" cy="${L}" rx="24" ry="11"/><circle class="g" cx="${cx}" cy="${L + v.iris}" r="7"/>`;
    }
    if (v.iris < 0) txt = '↑ olhar para cima';
    if (v.iris > 0) txt = '↓ olhar para baixo';
  } else if (v.tipo === 'obliqua') {
    g += `<g ${v.lado === 'E' ? 'transform="translate(300 0) scale(-1 1)"' : ''}>` +
      `<ellipse class="g" cx="140" cy="200" rx="88" ry="135"/>` +
      `<ellipse class="g" cx="118" cy="${L}" rx="24" ry="11"/>` +
      `<ellipse class="g" cx="188" cy="${L}" rx="13" ry="9"/>` +
      `<path class="g" d="M170 160 L212 238 L188 244"/>` +
      `<line class="mid" x1="212" y1="40" x2="212" y2="360"/></g>`;
    txt = v.lado === 'D' ? 'nariz para a direita da tela →' : '← nariz para a esquerda da tela';
  } else {
    g += `<g ${v.lado === 'E' ? 'transform="translate(300 0) scale(-1 1)"' : ''}>` +
      `<path class="g" d="M150 55 C210 55 215 110 212 150 L214 168 L244 228 L214 238 Q224 262 210 272 Q220 292 200 312 Q190 342 160 348"/>` +
      `<path class="g" d="M150 55 C85 55 65 130 78 205 C86 262 108 305 118 350"/>` +
      `<path class="g" d="M182 ${L - 6} L198 ${L} L182 ${L + 6}"/>` +
      `<ellipse class="g" cx="118" cy="${L + 15}" rx="12" ry="20"/></g>`;
    txt = v.lado === 'D' ? 'nariz para a direita da tela →' : '← nariz para a esquerda da tela';
  }
  return g + linha +
    `<text x="150" y="20" text-anchor="middle">${v.nome}</text>` +
    `<text x="150" y="388" text-anchor="middle">${txt || v.dica}</text>`;
}

// Próximo nome livre: se já existe foto igual no mesmo dia, acrescenta _2, _3...
function proximoNome(codigo, data, viewId, existentes) {
  let n = 1;
  while (existentes.has(nomeArquivo(codigo, data, viewId, n))) n++;
  return nomeArquivo(codigo, data, viewId, n);
}

/* ---------- Arquivo .zip feito no próprio aparelho (sem compressão) ---------- */
const CRC_T = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
function crc32(b) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < b.length; i++) c = CRC_T[(c ^ b[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}
// arquivos: [{ nome, bytes: Uint8Array, data: Date }] -> Uint8Array do .zip
function criarZip(arquivos) {
  const enc = new TextEncoder(), locais = [], central = [];
  let off = 0;
  for (const a of arquivos) {
    const nm = enc.encode(a.nome), d = a.data || new Date(), sz = a.bytes.length, crc = crc32(a.bytes);
    const tm = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
    const dt = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true);
    h.setUint16(10, tm, true); h.setUint16(12, dt, true); h.setUint32(14, crc, true);
    h.setUint32(18, sz, true); h.setUint32(22, sz, true); h.setUint16(26, nm.length, true);
    locais.push(new Uint8Array(h.buffer), nm, a.bytes);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true);
    c.setUint16(12, tm, true); c.setUint16(14, dt, true); c.setUint32(16, crc, true);
    c.setUint32(20, sz, true); c.setUint32(24, sz, true); c.setUint16(28, nm.length, true); c.setUint32(42, off, true);
    central.push(new Uint8Array(c.buffer), nm);
    off += 30 + nm.length + sz;
  }
  const tamCentral = central.reduce((s, p) => s + p.length, 0);
  const e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, arquivos.length, true); e.setUint16(10, arquivos.length, true);
  e.setUint32(12, tamCentral, true); e.setUint32(16, off, true);
  const partes = [...locais, ...central, new Uint8Array(e.buffer)];
  const out = new Uint8Array(partes.reduce((s, p) => s + p.length, 0));
  let p = 0; for (const x of partes) { out.set(x, p); p += x.length; }
  return out;
}
// Ficha do caso que vai dentro do .zip (sem dado do paciente).
function fichaCaso(codigo, fotos) {
  return 'FotoDoc - caso ' + codigo + '\nGerado em ' + new Date().toISOString() + '\nFotos: ' + fotos.length + '\n\n' +
    fotos.map(f => f.nome + '\n  ' + f.meta).join('\n\n') + '\n';
}

if (typeof module !== 'undefined') {
  module.exports = { VIEWS, limparCodigo, codigoValido, dataLocal, nomeArquivo, proximoNome, infoAparelho, textoAparelho, inserirComentarioJPEG, svgGuia, crc32, criarZip, fichaCaso };
}

/* ---------- Interface ---------- */
if (typeof document !== 'undefined') (function () {
  const $ = id => document.getElementById(id);
  const video = $('video'), overlay = $('overlay'), canvas = $('canvas');
  let view = VIEWS[0], stream = null, facing = 'environment';

  /* Banco de dados local (IndexedDB): as fotos ficam só neste aparelho. */
  const db = new Promise((ok, err) => {
    const r = indexedDB.open('fotodoc', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('fotos', { keyPath: 'nome' }).createIndex('codigo', 'codigo');
    r.onsuccess = () => ok(r.result); r.onerror = () => err(r.error);
  });
  const tx = (modo, fn) => db.then(d => new Promise((ok, err) => {
    const t = d.transaction('fotos', modo), r = fn(t.objectStore('fotos'));
    t.oncomplete = () => ok(r && r.result); t.onerror = () => err(t.error);
  }));
  const salvarFoto = f => tx('readwrite', s => s.put(f));
  const apagarFoto = nome => tx('readwrite', s => s.delete(nome));
  const fotosDoCaso = c => tx('readonly', s => s.index('codigo').getAll(c)).then(l => l.sort((a, b) => a.criado - b.criado));
  const todosNomes = () => tx('readonly', s => s.getAllKeys());

  const instalado = () => navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  $('avisoInstalar').hidden = instalado();

  // Nome do aparelho fica só neste aparelho (localStorage).
  $('devName').value = localStorage.getItem('fotodoc.devName') || '';

  // Seletor de incidências
  VIEWS.forEach(v => {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = v.nome; b.dataset.id = v.id;
    b.onclick = () => escolher(v);
    $('views').appendChild(b);
  });
  function escolher(v) {
    view = v;
    overlay.innerHTML = svgGuia(v);
    document.querySelectorAll('#views button').forEach(b => b.classList.toggle('on', b.dataset.id === v.id));
  }
  escolher(VIEWS[0]);
  $('chkLine').onchange = e => overlay.classList.toggle('noline', !e.target.checked);

  $('caseCode').oninput = e => { e.target.value = limparCodigo(e.target.value); };

  function aparelho() {
    const tr = stream && stream.getVideoTracks()[0];
    const st = tr && tr.getSettings ? tr.getSettings() : {};
    return infoAparelho(navigator, screen, {
      nomeManual: localStorage.getItem('fotodoc.devName'),
      dpr: window.devicePixelRatio,
      cameraLabel: tr && tr.label,
      res: st.width ? st.width + 'x' + st.height : (video.videoWidth ? video.videoWidth + 'x' + video.videoHeight : ''),
      standalone: instalado(),
    });
  }
  $('btnInfo').onclick = () => { $('devAuto').textContent = textoAparelho(aparelho()); $('infoDlg').showModal(); };
  $('infoDlg').addEventListener('close', () => {
    localStorage.setItem('fotodoc.devName', $('devName').value.trim().slice(0, 40));
  });

  async function abrirCamera() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      $('camMsg').textContent = 'Este navegador não liberou a câmera. Ela só funciona com o app aberto por um endereço https.';
      return;
    }
    if (stream) stream.getTracks().forEach(t => t.stop());
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: facing, width: { ideal: 4032 }, height: { ideal: 3024 } },
      });
      video.srcObject = stream;
      video.classList.toggle('mirror', facing === 'user');
      await video.play();
      $('camMsg').hidden = true;
      $('btnShot').disabled = false; $('btnFlip').disabled = false;
      $('btnStart').textContent = 'Reabrir';
    } catch (err) {
      $('camMsg').hidden = false;
      $('camMsg').textContent = 'Não consegui abrir a câmera (' + err.name + '). Verifique a permissão de câmera do Safari.';
    }
  }
  $('btnStart').onclick = abrirCamera;
  $('btnFlip').onclick = () => { facing = facing === 'environment' ? 'user' : 'environment'; abrirCamera(); };

  $('btnShot').onclick = () => {
    const codigo = limparCodigo($('caseCode').value);
    if (!codigoValido(codigo)) {
      alert('Digite um código do caso com 3 a 20 letras/números e pelo menos um número (ex.: CASO123). Nunca use o nome do paciente.');
      $('caseCode').focus(); return;
    }
    // Recorta o quadro da câmera no formato 3:4, igual ao que aparece na tela.
    const vw = video.videoWidth, vh = video.videoHeight;
    if (!vw) return;
    let sw = vw, sh = vw * 4 / 3;
    if (sh > vh) { sh = vh; sw = vh * 3 / 4; }
    canvas.width = Math.round(sw); canvas.height = Math.round(sh);
    canvas.getContext('2d').drawImage(video, (vw - sw) / 2, (vh - sh) / 2, sw, sh, 0, 0, canvas.width, canvas.height);
    const agora = new Date(), data = dataLocal(agora), viewId = view.id, cam = facing === 'user' ? 'frontal' : 'traseira';

    canvas.toBlob(async blob => {
      try {
        const nome = proximoNome(codigo, data, viewId, new Set(await todosNomes()));
        const meta = 'FotoDoc | ' + nome + ' | ' + agora.toISOString() + ' | incidencia=' + viewId +
          ' | camera=' + cam + ' | ' + textoAparelho(aparelho()).replace(/\n/g, ' | ');
        const bytes = inserirComentarioJPEG(new Uint8Array(await blob.arrayBuffer()), meta);
        await salvarFoto({ nome, codigo, data, view: viewId, meta, criado: agora.getTime(), bytes });
        if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
        $('ultima').textContent = 'Salva no aparelho: ' + nome;
        listarCasos();
      } catch (err) {
        alert('Não consegui salvar a foto (' + (err && err.name) + '). Pode faltar espaço no aparelho.');
      }
    }, 'image/jpeg', 0.92);
  };

  /* Lista de casos e galeria */
  async function listarCasos() {
    const nomes = await todosNomes(), cont = {};
    nomes.forEach(n => { const c = n.split('_')[0]; cont[c] = (cont[c] || 0) + 1; });
    const ul = $('caseList'); ul.innerHTML = '';
    const codigos = Object.keys(cont).sort();
    if (!codigos.length) ul.innerHTML = '<li class="vazio">Nenhuma foto salva ainda.</li>';
    codigos.forEach(c => {
      const li = document.createElement('li');
      li.innerHTML = '<span></span><button type="button" class="ghost">Abrir</button>';
      li.querySelector('span').textContent = c + ' (' + cont[c] + (cont[c] > 1 ? ' fotos)' : ' foto)');
      li.querySelector('button').onclick = () => abrirCaso(c);
      ul.appendChild(li);
    });
    if (navigator.storage && navigator.storage.estimate) {
      const e = await navigator.storage.estimate();
      $('espaco').textContent = 'Espaço usado pelo app: ' + (e.usage / 1048576).toFixed(1) + ' MB';
    }
  }

  let casoAberto = null, urls = [], zipFile = null;
  function limparUrls() { urls.forEach(u => URL.revokeObjectURL(u)); urls = []; }
  async function abrirCaso(c) {
    casoAberto = c; limparUrls(); zipFile = null;
    $('btnShare').hidden = true; $('lnkZip').hidden = true;
    const fotos = await fotosDoCaso(c);
    $('caseTitle').textContent = 'Caso ' + c;
    const ul = $('photoList'); ul.innerHTML = '';
    fotos.forEach(f => {
      const url = URL.createObjectURL(new Blob([f.bytes], { type: 'image/jpeg' })); urls.push(url);
      const li = document.createElement('li');
      li.innerHTML = '<img alt=""><span class="nm"></span><button type="button" class="perigo">Apagar</button>';
      li.querySelector('img').src = url;
      li.querySelector('.nm').textContent = f.nome;
      li.querySelector('button').onclick = async () => {
        if (!confirm('Apagar a foto ' + f.nome + '? Não dá para desfazer.')) return;
        await apagarFoto(f.nome); await listarCasos();
        if ((await fotosDoCaso(c)).length) abrirCaso(c); else $('caseDlg').close();
      };
      ul.appendChild(li);
    });
    if (!$('caseDlg').open) $('caseDlg').showModal();
  }
  $('caseDlg').addEventListener('close', () => { limparUrls(); zipFile = null; });
  $('btnClose').onclick = () => $('caseDlg').close();

  $('btnDelCase').onclick = async () => {
    const fotos = await fotosDoCaso(casoAberto);
    if (!confirm('Apagar as ' + fotos.length + ' fotos do caso ' + casoAberto + '? Não dá para desfazer.')) return;
    await tx('readwrite', s => { fotos.forEach(f => s.delete(f.nome)); });
    $('caseDlg').close(); listarCasos();
  };

  // 1º toque: monta o .zip no aparelho. 2º toque: abre o menu Compartilhar do iPhone.
  $('btnZip').onclick = async () => {
    const fotos = await fotosDoCaso(casoAberto);
    const arquivos = fotos.map(f => ({ nome: f.nome, bytes: f.bytes, data: new Date(f.criado) }));
    arquivos.push({ nome: casoAberto + '_ficha.txt', bytes: new TextEncoder().encode(fichaCaso(casoAberto, fotos)), data: new Date() });
    const nomeZip = 'FotoDoc_' + casoAberto + '_' + dataLocal(new Date()) + '.zip';
    zipFile = new File([criarZip(arquivos)], nomeZip, { type: 'application/zip' });
    const url = URL.createObjectURL(zipFile); urls.push(url);
    const a = $('lnkZip'); a.href = url; a.download = nomeZip; a.hidden = false;
    $('btnShare').hidden = !(navigator.canShare && navigator.canShare({ files: [zipFile] }));
  };
  $('btnShare').onclick = () => {
    if (zipFile) navigator.share({ files: [zipFile], title: zipFile.name }).catch(() => {});
  };

  listarCasos().catch(() => { $('espaco').textContent = 'Este navegador não permite salvar fotos no aparelho.'; });

  // Service worker: guarda os arquivos do app para abrir sem internet.
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
})();
