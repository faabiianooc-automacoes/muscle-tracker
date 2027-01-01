/* Copia as atividades e o sono do Garmin Connect para o Firestore do app.
   Roda no GitHub Actions. O repositório é público, e os logs também: nunca imprima chaves,
   respostas das APIs nem dados das atividades. Só contagens e nomes de campos. */
import { createSign } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const GARMIN = 'https://personal.connectapi.garmin.com';
const PAGINA = 100;
const DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const espera = ms => new Promise(ok => setTimeout(ok, ms));
const menosDias = (iso, n) => new Date(Date.parse(iso + 'T00:00:00Z') - n * 864e5).toISOString().slice(0, 10);

export async function chama(oQue, url, op = {}, pausa = espera) {
  for (let i = 0; ; i++) {
    const r = await fetch(url, { ...op, signal: AbortSignal.timeout(30000) });
    if (r.ok) return r;
    if (i < 3 && (r.status === 429 || r.status >= 500)) { await pausa(5000 * 2 ** i); continue; }
    throw Object.assign(new Error(`${oQue}: HTTP ${r.status}`), { status: r.status });
  }
}

/* ---------- Garmin ---------- */
export async function tokenGarmin(chave, pausa) {
  try {
    const r = await chama('Garmin (token)', GARMIN + '/personalapitoken-service/personal-api/personal-api-key/token',
      { method: 'POST', headers: { Accept: '*/*', Authorization: 'ApiKey ' + chave } }, pausa);
    return (await r.text()).trim();
  } catch (e) {
    if (e.status === 401 || e.status === 403) e.message += '. A chave não foi aceita: ela pode ter vencido ou sido apagada. Crie outra no Garmin Connect e atualize o segredo GARMIN_API_KEY.';
    throw e;
  }
}
export async function atividades(token, desde, ate, pausa) {
  const todas = new Map();
  for (let start = 0; ;) {
    const q = new URLSearchParams({ start, limit: PAGINA, startDate: desde, endDate: ate });
    const r = await chama('Garmin (atividades)', `${GARMIN}/activitylist-service/activities/search/activities?${q}`,
      { headers: { Accept: 'application/json', Authorization: 'Bearer ' + token } }, pausa);
    const txt = await r.text(), lista = txt ? JSON.parse(txt) : [];
    if (!Array.isArray(lista)) throw new Error('Garmin (atividades): a resposta não é uma lista. Campos: ' + Object.keys(lista ?? {}).join(', '));
    const antes = todas.size;
    lista.forEach(a => todas.set(String(a.activityId), a));
    if (!lista.length || todas.size === antes) return [...todas.values()];
    start += lista.length;
  }
}

/* Sono: o Garmin devolve no máximo 31 dias por pedido. */
export async function noites(token, desde, ate, pausa) {
  const todas = [];
  for (let de = desde; de <= ate; de = menosDias(de, -31)) {
    const fim = menosDias(de, -30), q = new URLSearchParams({ startDate: de, endDate: fim < ate ? fim : ate });
    const r = await chama('Garmin (sono)', `${GARMIN}/sleep-service/sleep/dailySleepSummariesByDate?${q}`,
      { headers: { Accept: 'application/json', Authorization: 'Bearer ' + token } }, pausa);
    const txt = await r.text(), lista = txt ? JSON.parse(txt) : [];
    if (!Array.isArray(lista)) throw new Error('Garmin (sono): a resposta não é uma lista. Campos: ' + Object.keys(lista ?? {}).join(', '));
    todas.push(...lista);
  }
  return todas;
}
/* O horário local vem como data em texto ou em milissegundos já deslocados para o fuso da pessoa. */
const horaLocal = v => {
  const m = /^\d{4}-\d\d-\d\d[T ](\d\d:\d\d)/.exec(v ?? '');
  if (m) return m[1];
  return /^\d{12,13}$/.test(String(v)) ? new Date(+v).toISOString().slice(11, 16) : null;
};
/* Devolve a noite no formato do app, com o dia em que a pessoa acordou, ou null se não houve sono medido. */
export function noite(s) {
  if (!inteiro(s.sleepTimeSeconds)) return null;
  if (!/^\d{4}-\d\d-\d\d$/.test(s.calendarDate ?? '')) throw new Error('O Garmin mudou o formato do sono. Falta: calendarDate. Campos recebidos: ' + Object.keys(s).join(', '));
  const seg = v => Number.isFinite(v) && v >= 0 ? Math.round(v) : null, nota = s.sleepScores?.overall?.value;
  const n = { id: s.calendarDate, data: s.calendarDate, tipo: 'sono', origem: 'garmin', tempoS: inteiro(s.sleepTimeSeconds),
    profundoS: seg(s.deepSleepSeconds), leveS: seg(s.lightSleepSeconds), remS: seg(s.remSleepSeconds), acordadoS: seg(s.awakeSleepSeconds),
    nota: inteiro(nota), inicio: horaLocal(s.sleepStartTimestampLocal), fim: horaLocal(s.sleepEndTimestampLocal) };
  return Object.fromEntries(Object.entries(n).filter(([, v]) => v !== null));
}

/* Devolve o registro no formato do app, ou null se a atividade não tem tempo.
   Corrida com distância e força têm telas próprias no app; todo o resto, inclusive tipos novos, entra como 'atividade'
   com o tipo do Garmin em 'esporte'. */
const EX = { corrida: 'Corrida', forca: 'Musculação', atividade: 'Atividade' };
const tipoNoApp = (t, distancia) => t === 'strength_training' ? 'forca' : distancia && /(^|_)run(ning)?(_|$)/.test(t) ? 'corrida' : 'atividade';
const inteiro = n => Number.isFinite(n) && n > 0 ? Math.round(n) : null;
export function registro(a) {
  const chave = a.activityType?.typeKey, falta = [], distanciaM = inteiro(a.distance), tipo = tipoNoApp(chave, distanciaM), forca = tipo === 'forca';
  if (typeof chave !== 'string') falta.push('activityType.typeKey');
  if (!/^\d+$/.test(String(a.activityId))) falta.push('activityId');
  const m = /^(\d{4}-\d\d-\d\d)[T ](\d\d:\d\d)/.exec(a.startTimeLocal ?? '');
  if (!m) falta.push('startTimeLocal');
  if (/(^|_)run(ning)?(_|$)/.test(chave) && !('distance' in a)) falta.push('distance');
  if (!('duration' in a) && !('movingDuration' in a)) falta.push('duration');
  if (falta.length) throw new Error(`O Garmin mudou o formato das atividades. Faltam: ${falta.join(', ')}. Campos recebidos: ${Object.keys(a).join(', ')}`);
  /* Sem deslocamento, o tempo em movimento do relógio deixa de fora pausas que fazem parte do treino. */
  const tempoS = (forca || !distanciaM ? null : inteiro(a.movingDuration)) ?? inteiro(a.duration) ?? inteiro(a.movingDuration);
  if (!tempoS) return null;
  const r = {
    id: 'garmin-' + a.activityId, tipo, ...(tipo === 'atividade' ? { esporte: chave } : {}), ex: EX[tipo], reps: [], data: m[1],
    dia: DIAS[new Date(m[1] + 'T00:00:00Z').getUTCDay()], hora: m[2], ...(forca ? {} : { distanciaM: distanciaM ?? 0 }), tempoS, esforco: null, obs: '', origem: 'garmin',
  };
  if (typeof a.activityName === 'string' && a.activityName) r.titulo = a.activityName;
  if (inteiro(a.averageHR)) r.fcMedia = inteiro(a.averageHR);
  if (inteiro(a.maxHR)) r.fcMax = inteiro(a.maxHR);
  return r;
}

/* Só entra atividade nova. Importada antes não volta, mesmo que tenha sido apagada no app.
   Um cardio digitado à mão vale por um do Garmin do mesmo tipo e dia, com distância até 10% diferente
   ou, se um dos dois não tem distância, com tempo até 20% diferente.
   O index.html repete esta regra para avisar quem digita depois da sincronização: mude as duas juntas. */
const FAMILIAS = [['corrida', /(^|_)run(ning)?(_|$)/], ['caminhada', /walk|hiking/], ['bicicleta', /cycling|biking|(^|_)(bike|ride)(_|$)/], ['natacao', /swim/], ['remo', /rowing/], ['escada', /stair/]];
const familia = r => r.tipo === 'corrida' ? 'corrida' : r.tipo === 'atividade' ? FAMILIAS.find(f => f[1].test(r.esporte))?.[0] ?? r.esporte : null;
const perto = (a, b, folga) => Math.abs(a - b) <= b * folga;
export const mesma = (manual, c) => manual.data === c.data && familia(manual) === familia(c)
  && (manual.distanciaM && c.distanciaM ? perto(manual.distanciaM, c.distanciaM, .1) : perto(manual.tempoS, c.tempoS, .2));
export function escolhe(lidas, noApp, importadas) {
  const ja = new Set([...importadas, ...noApp.map(r => r.id)]);
  const manuais = noApp.filter(r => familia(r) && r.origem !== 'garmin');
  const novas = [];
  let repetidas = 0;
  for (const c of lidas) {
    const i = manuais.findIndex(r => mesma(r, c));
    if (i >= 0) manuais.splice(i, 1);
    if (ja.has(c.id)) continue;
    if (i >= 0) repetidas++; else novas.push(c);
  }
  return { novas, repetidas };
}

/* ---------- Firestore ---------- */
const poe = v => v === null ? { nullValue: null } : Array.isArray(v) ? { arrayValue: { values: v.map(poe) } }
  : typeof v === 'number' ? { integerValue: String(v) } : { stringValue: v };
const tira = v => 'integerValue' in v ? +v.integerValue : 'doubleValue' in v ? v.doubleValue
  : 'arrayValue' in v ? (v.arrayValue.values ?? []).map(tira) : v.stringValue ?? null;
const campos = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, poe(v)]));
const objeto = d => ({ ...Object.fromEntries(Object.entries(d.fields ?? {}).map(([k, v]) => [k, tira(v)])), id: d.name.split('/').pop() });

export async function tokenGoogle(conta, escopo = 'https://www.googleapis.com/auth/datastore') {
  const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url'), agora = Math.floor(Date.now() / 1000);
  const corpo = b64({ alg: 'RS256', typ: 'JWT' }) + '.' + b64({
    iss: conta.client_email, scope: escopo,
    aud: 'https://oauth2.googleapis.com/token', iat: agora, exp: agora + 3600,
  });
  const jwt = corpo + '.' + createSign('RSA-SHA256').update(corpo).sign(conta.private_key, 'base64url');
  const r = await chama('Google (token)', 'https://oauth2.googleapis.com/token',
    { method: 'POST', body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: jwt }) });
  return (await r.json()).access_token;
}
export function banco(projeto, token, base = 'https://firestore.googleapis.com') {
  const raiz = `projects/${projeto}/databases/(default)/documents`;
  const pede = (oQue, caminho, corpo) => chama('Firestore ' + oQue, `${base}/v1/${raiz}${caminho}`,
    { method: corpo ? 'POST' : 'GET', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: corpo && JSON.stringify(corpo) });
  return {
    async usuario() {
      const contas = [];
      for (let pagina = ''; pagina !== undefined;) {
        const { documents = [], nextPageToken } = await (await pede('(contas)', `/usuarios?showMissing=true&pageSize=300&mask.fieldPaths=criado${pagina && '&pageToken=' + encodeURIComponent(pagina)}`)).json();
        contas.push(...documents.map(d => d.name.split('/').pop())); pagina = nextPageToken;
      }
      if (contas.length < 2) { if (contas.length) return contas[0]; throw new Error('Nenhuma conta no app. Entre no app uma vez antes de sincronizar.'); }
      /* Com mais gente no app, vale a conta que já sincronizava. Só este script grava em sync/. */
      const ja = [];
      for (const uid of contas) if (await this.estado(uid)) ja.push(uid);
      if (ja.length !== 1) throw new Error('Há mais de uma conta no app. Informe a sua no segredo FIREBASE_UID.');
      return ja[0];
    },
    async estado(uid) {
      try { return objeto(await (await pede('(estado)', `/usuarios/${uid}/sync/garmin`)).json()); }
      catch (e) { if (e.status === 404) return null; throw e; }
    },
    async registros(uid, desde, colecao = 'registros') {
      const l = await (await pede(`(${colecao})`, `/usuarios/${uid}:runQuery`, { structuredQuery: {
        from: [{ collectionId: colecao }],
        where: { fieldFilter: { field: { fieldPath: 'data' }, op: 'GREATER_THAN_OR_EQUAL', value: { stringValue: desde } } },
      } })).json();
      return l.filter(x => x.document).map(x => objeto(x.document));
    },
    /* O sono pode ser corrigido pelo Garmin depois: a noite é regravada. O estado só muda no campo sonoAte. */
    async gravaSono(uid, noites, sonoAte) {
      const nome = c => `${raiz}/usuarios/${uid}/${c}`;
      await pede('(sono)', ':commit', { writes: [
        ...noites.map(({ id, ...r }) => ({ update: { name: nome('sono/' + id), fields: campos(r) } })),
        { update: { name: nome('sync/garmin'), fields: campos({ sonoAte }) }, updateMask: { fieldPaths: ['sonoAte'] } },
      ] });
    },
    /* Atividades e estado vão juntos: ou grava tudo, ou nada. */
    async grava(uid, novas, estado) {
      const nome = c => `${raiz}/usuarios/${uid}/${c}`;
      await pede('(gravação)', ':commit', { writes: [
        ...novas.map(({ id, ...r }) => ({ update: { name: nome('registros/' + id), fields: campos(r) }, currentDocument: { exists: false } })),
        { update: { name: nome('sync/garmin'), fields: campos(estado) }, updateMask: { fieldPaths: Object.keys(estado) } },
      ] });
    },
  };
}

/* Aumente ao incluir um tipo de atividade: a próxima execução relê os 12 meses. */
const VERSAO = 3;
export async function sincroniza({ chave, db, uid, desde, hoje, pausa }) {
  uid ||= await db.usuario();
  const estado = await db.estado(uid), importadas = estado?.ids ?? [];
  const token = await tokenGarmin(chave, pausa), pedido = desde;
  desde ||= estado?.ultima && estado.versao === VERSAO ? menosDias(estado.ultima, 14) : menosDias(hoje, 365);
  /* O fuso do Fabiano pode estar um dia atrás ou à frente do UTC. */
  const lista = await atividades(token, desde, menosDias(hoje, -1), pausa);
  const lidas = lista.map(registro).filter(Boolean).sort((a, b) => a.data < b.data ? -1 : 1);
  const { novas, repetidas } = escolhe(lidas, await db.registros(uid, desde), importadas);
  for (let i = 0; i === 0 || i < novas.length; i += 400) {
    const lote = novas.slice(i, i + 400);
    importadas.push(...lote.map(r => r.id));
    await db.grava(uid, lote, { ids: importadas, ultima: hoje, versao: VERSAO });
  }
  /* O sono vem depois: se falhar, as atividades já estão gravadas, e o próximo pedido recomeça de onde parou. */
  const deSono = pedido || (estado?.sonoAte ? menosDias(estado.sonoAte, 14) : menosDias(hoje, 365));
  const lidasSono = await noites(token, deSono, menosDias(hoje, -1), pausa), dormidas = new Map(lidasSono.map(noite).filter(Boolean).map(n => [n.id, n]));
  if (lidasSono.length && !dormidas.size) console.log('::warning::O Garmin respondeu sem tempo de sono. Campos recebidos: ' + Object.keys(lidasSono[0]).join(', '));
  const igual = o => JSON.stringify(Object.entries(o).sort(([a], [b]) => a < b ? -1 : 1));
  const noApp = new Map((await db.registros(uid, deSono, 'sono')).map(n => [n.id, igual(n)]));
  const mudou = [...dormidas.values()].filter(n => noApp.get(n.id) !== igual(n));
  for (let i = 0; i === 0 || i < mudou.length; i += 400) await db.gravaSono(uid, mudou.slice(i, i + 400), i + 400 >= mudou.length ? hoje : estado?.sonoAte ?? null);
  return { noites: dormidas.size, noitesNovas: mudou.length, atividades: lista.length, corridas: lidas.filter(r => r.tipo === 'corrida').length, forca: lidas.filter(r => r.tipo === 'forca').length, outras: lidas.filter(r => r.tipo === 'atividade').length, novas: novas.length, repetidas };
}

async function principal() {
  const { GARMIN_API_KEY: chave, FIREBASE_SERVICE_ACCOUNT: json, FIREBASE_UID: uid, DESDE: desde } = process.env;
  if (!chave?.trim()) throw new Error('Falta o segredo GARMIN_API_KEY.');
  if (!json?.trim()) throw new Error('Falta o segredo FIREBASE_SERVICE_ACCOUNT. Veja o README.');
  let conta;
  try { conta = JSON.parse(json); } catch { throw new Error('O segredo FIREBASE_SERVICE_ACCOUNT não é um JSON válido. Cole o arquivo inteiro.'); }
  if (desde && !/^\d{4}-\d\d-\d\d$/.test(desde)) throw new Error('A data inicial precisa ser AAAA-MM-DD.');
  const db = banco(conta.project_id, await tokenGoogle(conta));
  const r = await sincroniza({ chave: chave.trim(), db, uid: uid?.trim(), desde, hoje: new Date().toISOString().slice(0, 10) });
  console.log(`Atividades lidas: ${r.atividades}. Corridas: ${r.corridas}. Força: ${r.forca}. Outras: ${r.outras}. Novas no app: ${r.novas}. Já digitadas à mão: ${r.repetidas}. Noites de sono: ${r.noites}. Novas ou corrigidas: ${r.noitesNovas}.`);
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href)
  principal().catch(e => { console.error('::error::' + e.message); process.exitCode = 1; });
