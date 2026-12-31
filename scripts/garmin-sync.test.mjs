/* node --test scripts/garmin-sync.test.mjs
   Com FIRESTORE_EMULATOR_HOST definido, testa também a gravação de verdade no emulador. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, createVerify } from 'node:crypto';
import { banco, noite, noites, registro, escolhe, sincroniza, tokenGarmin, tokenGoogle } from './garmin-sync.mjs';

const ativ = (id, o = {}) => ({ activityId: id, activityName: 'Corrida leve', activityType: { typeKey: 'running' }, startTimeLocal: '2026-12-27 06:40:11', distance: 8012.4, duration: 2900.7, movingDuration: 2850.2, averageHR: 148, maxHR: 171, ...o });
const semPausa = () => {};
const real = globalThis.fetch;
const dorme = (d, o = {}) => ({ calendarDate: d, sleepTimeSeconds: 27000, deepSleepSeconds: 5400, lightSleepSeconds: 15000, remSleepSeconds: 6600, awakeSleepSeconds: 0, sleepStartTimestampLocal: d + 'T00:12:00.0', sleepEndTimestampLocal: d + 'T07:42:00.0', sleepScores: { overall: { value: 81 } }, ...o });
function garmin(t, lista, vistos = [], sono = []) {
  t.mock.method(globalThis, 'fetch', async (url, op) => {
    const u = new URL(url);
    if (u.hostname !== 'personal.connectapi.garmin.com') return real(url, op);
    if (u.pathname.endsWith('/dailySleepSummariesByDate')) {
      const [de, ate] = ['startDate', 'endDate'].map(k => u.searchParams.get(k));
      assert.ok((Date.parse(ate) - Date.parse(de)) / 864e5 <= 30, 'mais de 31 dias por pedido');
      return Response.json(sono.filter(n => n.calendarDate >= de && n.calendarDate <= ate));
    }
    vistos.push({ u, op });
    if (u.pathname.endsWith('/token')) return new Response('jwt\n');
    const i = +u.searchParams.get('start');
    return Response.json(lista.slice(i, i + 2));
  });
  return vistos;
}

test('converte a corrida para o formato do app', () => {
  assert.deepEqual(registro(ativ(1)), { id: 'garmin-1', tipo: 'corrida', ex: 'Corrida', reps: [], data: '2026-12-27', dia: 'Domingo', hora: '06:40', distanciaM: 8012, tempoS: 2850, esforco: null, obs: '', origem: 'garmin', titulo: 'Corrida leve', fcMedia: 148, fcMax: 171 });
  assert.equal(registro(ativ(1, { movingDuration: null, averageHR: null })).tempoS, 2901);
});
test('converte a sessão de força, sem exigir distância', () => {
  const { distance, ...a } = ativ(5, { activityName: 'Força', activityType: { typeKey: 'strength_training' }, movingDuration: 900, duration: 3300.4 });
  assert.deepEqual(registro(a), { id: 'garmin-5', tipo: 'forca', ex: 'Musculação', reps: [], data: '2026-12-27', dia: 'Domingo', hora: '06:40', tempoS: 3300, esforco: null, obs: '', origem: 'garmin', titulo: 'Força', fcMedia: 148, fcMax: 171 });
  assert.equal(escolhe([registro(a)], [{ id: 'x', tipo: 'corrida', origem: 'manual', data: '2026-12-27', distanciaM: 8000 }], []).novas.length, 1);
});
test('qualquer outro tipo entra como atividade, inclusive um que ainda não existe', () => {
  const c = (k, o) => registro(ativ(6, { activityType: { typeKey: k }, ...o }));
  const { titulo, ...w } = c('walking');
  assert.deepEqual(w, { id: 'garmin-6', tipo: 'atividade', esporte: 'walking', ex: 'Atividade', reps: [], data: '2026-12-27', dia: 'Domingo', hora: '06:40', distanciaM: 8012, tempoS: 2850, esforco: null, obs: '', origem: 'garmin', fcMedia: 148, fcMax: 171 });
  for (const k of ['cycling', 'yoga', 'esporte_novo']) assert.deepEqual([c(k).tipo, c(k).esporte], ['atividade', k]);
  const { distance, ...semDist } = ativ(7, { activityType: { typeKey: 'yoga' }, movingDuration: 60 });
  assert.deepEqual([registro(semDist).distanciaM, registro(semDist).tempoS], [0, 2901]);
  const manual = { id: 'x', tipo: 'corrida', origem: 'manual', data: '2026-12-27', distanciaM: 8000 };
  assert.equal(escolhe([c('walking')], [manual], []).novas.length, 1);
});
test('corrida com distância é corrida; sem distância vira atividade; sem tempo não entra', () => {
  for (const k of ['running', 'trail_running', 'treadmill_running', 'virtual_run']) assert.equal(registro(ativ(1, { activityType: { typeKey: k } })).tipo, 'corrida', k);
  assert.equal(registro(ativ(1, { distance: 0 })).tipo, 'atividade');
  assert.equal(registro(ativ(1, { duration: 0, movingDuration: 0 })), null);
});
test('formato inesperado falha mostrando nomes de campos, sem valores', () => {
  const { distance, ...a } = ativ(1);
  assert.throws(() => registro(a), e => /Faltam: distance/.test(e.message) && !/Corrida leve|148/.test(e.message));
});
test('não repete importada, apagada nem digitada à mão', () => {
  const c = [1, 2, 3, 4].map(i => registro(ativ(i, { distance: i * 3000 })));
  const manual = { id: 'x', tipo: 'corrida', origem: 'manual', data: '2026-12-27', distanciaM: 9300 };
  const r = escolhe(c, [c[0], manual, { id: 'y', ex: 'Supino', data: '2026-12-27' }], ['garmin-2']);
  assert.deepEqual([r.novas.map(x => x.id), r.repetidas], [['garmin-4'], 1]);
});
test('uma corrida à mão vale por uma só do Garmin', () => {
  const c = [registro(ativ(1)), registro(ativ(2))];
  assert.equal(escolhe(c, [{ id: 'x', tipo: 'corrida', origem: 'manual', data: '2026-12-27', distanciaM: 8000 }], []).novas.length, 1);
});
test('cardio à mão vale pelo equivalente do Garmin, por distância ou por tempo', () => {
  const g = (k, o = {}) => registro(ativ(1, { activityType: { typeKey: k }, ...o }));
  const m = (esporte, distanciaM, tempoS, o = {}) => ({ id: 'x', tipo: 'atividade', esporte, origem: 'manual', data: '2026-12-27', distanciaM, tempoS, ...o });
  const novas = (c, manual) => escolhe([c], [manual], []).novas.length;
  assert.equal(novas(g('road_biking'), m('cycling', 8200, 100)), 0);
  assert.equal(novas(g('walking'), m('walking', 0, 2700)), 0);
  assert.equal(novas(g('running', { distance: 0 }), m('running', 0, 3000)), 0);
  assert.equal(novas(g('walking'), m('walking', 0, 1200)), 1);
  assert.equal(novas(g('walking'), m('cycling', 8000, 2850)), 1);
  assert.equal(novas(g('walking'), m('walking', 8000, 2850, { data: '2026-12-26' })), 1);
  assert.equal(novas(g('strength_training'), m('indoor_cardio', 0, 2900)), 1);
});
test('chave recusada explica o que fazer e não aparece no erro', async t => {
  t.mock.method(globalThis, 'fetch', async () => new Response('segredo', { status: 401 }));
  await assert.rejects(tokenGarmin('segredo', semPausa), e => /GARMIN_API_KEY/.test(e.message) && !/segredo\b(?! GARMIN)/.test(e.message));
});
test('espera e tenta de novo quando o Garmin limita os pedidos', async t => {
  let n = 0;
  t.mock.method(globalThis, 'fetch', async () => ++n < 3 ? new Response('', { status: 429 }) : new Response('jwt'));
  assert.equal(await tokenGarmin('k', semPausa), 'jwt');
});
test('assina o pedido de token do Google', async t => {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  t.mock.method(globalThis, 'fetch', async (url, op) => {
    const [a, b, s] = op.body.get('assertion').split('.');
    assert.ok(createVerify('RSA-SHA256').update(a + '.' + b).verify(publicKey, s, 'base64url'));
    assert.equal(JSON.parse(Buffer.from(b, 'base64url')).iss, 'a@b');
    return Response.json({ access_token: 'ok' });
  });
  assert.equal(await tokenGoogle({ client_email: 'a@b', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) }), 'ok');
});

test('converte a noite; horário em texto ou em milissegundos, campos ausentes e noite sem sono', () => {
  const { id, ...n } = noite(dorme('2026-12-29'));
  assert.deepEqual([id, n], ['2026-12-29', { data: '2026-12-29', tipo: 'sono', origem: 'garmin', tempoS: 27000, profundoS: 5400, leveS: 15000, remS: 6600, acordadoS: 0, nota: 81, inicio: '00:12', fim: '07:42' }]);
  assert.equal(noite(dorme('2026-12-29', { sleepStartTimestampLocal: Date.UTC(2026, 11, 28, 23, 5) })).inicio, '23:05');
  assert.deepEqual(noite({ calendarDate: '2026-12-29', sleepTimeSeconds: 100 }), { id: '2026-12-29', data: '2026-12-29', tipo: 'sono', origem: 'garmin', tempoS: 100 });
  assert.equal(noite({ calendarDate: '2026-12-29', sleepTimeSeconds: null }), null);
  assert.throws(() => noite({ sleepTimeSeconds: 100 }), /Falta: calendarDate/);
});
test('pede o sono em blocos de 31 dias, sem pular nem repetir', async t => {
  const todos = Array.from({ length: 100 }, (_, i) => dorme(new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10)));
  garmin(t, [], [], todos);
  const l = await noites('t', '2026-01-01', '2026-04-10', semPausa);
  assert.deepEqual(l.map(n => n.calendarDate), todos.map(n => n.calendarDate));
});

const host = process.env.FIRESTORE_EMULATOR_HOST;
test('sincroniza no Firestore, sem trazer de volta nem sobrescrever', { skip: !host && 'sem emulador' }, async t => {
  const projeto = 'demo-' + Date.now(), base = 'http://' + host, db = banco(projeto, 'owner', base);
  const doc = (id, metodo, fields) => real(`${base}/v1/projects/${projeto}/databases/(default)/documents/usuarios/u1/registros/${id}`, { method: metodo, headers: { Authorization: 'Bearer owner' }, body: fields && JSON.stringify({ fields }) });
  await assert.rejects(db.usuario(), /Nenhuma conta/);
  await doc('supino', 'PATCH', { ex: { stringValue: 'Supino' }, data: { stringValue: '2026-12-20' }, reps: { arrayValue: {} } });
  const lista = [ativ(1), ativ(2, { activityType: { typeKey: 'strength_training' } }), ativ(3, { distance: 5000 })];
  const sono = [dorme('2025-12-29'), dorme('2026-12-28'), dorme('2026-12-29', { sleepTimeSeconds: null })];
  const vistos = garmin(t, lista, [], sono), roda = () => sincroniza({ chave: 'k', db, hoje: '2026-12-29', pausa: semPausa });
  assert.deepEqual(await roda(), { atividades: 3, corridas: 2, forca: 1, outras: 0, novas: 3, repetidas: 0, noites: 2, noitesNovas: 2 });
  assert.equal(vistos[1].u.searchParams.get('startDate'), '2025-12-29');
  const { id, ...esperado } = registro(lista[0]);
  const lido = (await db.registros('u1', '2026-01-01')).find(r => r.id === id);
  assert.deepEqual(lido, { ...esperado, id });
  await doc('garmin-1', 'DELETE');
  await doc('garmin-3?updateMask.fieldPaths=esforco', 'PATCH', { esforco: { integerValue: '7' } });
  lista.push(ativ(4, { distance: 3000 }));
  assert.equal((await roda()).novas, 1);
  assert.equal(vistos.at(-1).u.searchParams.get('startDate'), '2026-12-15');
  const fim = await db.registros('u1', '2026-01-01');
  assert.deepEqual(fim.map(r => r.id).sort(), ['garmin-2', 'garmin-3', 'garmin-4', 'supino']);
  assert.equal(fim.find(r => r.id === 'garmin-3').esforco, 7);
  /* outra pessoa entrou no app: continua valendo a conta que já sincronizava */
  await real(`${base}/v1/projects/${projeto}/databases/(default)/documents/usuarios/a0`, { method: 'PATCH', headers: { Authorization: 'Bearer owner' }, body: JSON.stringify({ fields: { nome: { stringValue: 'Ana' } } }) });
  assert.equal(await db.usuario(), 'u1');
  assert.equal((await roda()).novas, 0);
  /* sono: a noite corrigida e a nova são gravadas; o que não mudou, não; o estado das atividades continua */
  sono[1].sleepTimeSeconds = 28800; sono[2].sleepTimeSeconds = 25000;
  const r2 = await roda();
  assert.deepEqual([r2.noites, r2.noitesNovas, r2.novas], [2, 2, 0]);
  assert.equal((await roda()).noitesNovas, 0);
  assert.deepEqual((await db.registros('u1', '2026-01-01', 'sono')).map(n => [n.id, n.tempoS]), [['2026-12-28', 28800], ['2026-12-29', 25000]]);
  const est = await db.estado('u1');
  assert.deepEqual([est.sonoAte, est.ultima, est.ids.length], ['2026-12-29', '2026-12-29', 4]);
  /* estado gravado antes de existir a força: relê os 12 meses e a apagada continua fora */
  await db.grava('u1', [], { ids: ['garmin-1', 'garmin-3', 'garmin-4'], ultima: '2026-12-29', versao: 2 });
  await doc('garmin-2', 'DELETE');
  assert.equal((await roda()).novas, 1);
  assert.equal(vistos.at(-1).u.searchParams.get('startDate'), '2025-12-29');
  assert.ok(!(await db.registros('u1', '2026-01-01')).some(r => r.id === 'garmin-1'));
});
