/* Totais do piloto, modelos de ficha e alerta de estagnação. Rodar: node --test scripts/piloto.test.mjs */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resume } from './piloto.mjs';
import { publicaRegras, publicaSite } from './publicar.mjs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const pega = (de, ate) => { const i = html.indexOf(de), j = html.indexOf(ate, i); assert.ok(i >= 0 && j > i, 'trecho não encontrado: ' + de); return html.slice(i, j); };
const linha = n => pega(`const ${n}=`, '\n');
const { fichaModelo, parados, DIAS } = new Function(`${pega('const PADRAO =', '\n')}\n${['LIVRES', 'DIAS', 'uid', 'copia', 'hoje', 'numero', 'doisD', 'somaDias', 'conta_', 'cargaDaSerie', 'seriesDe', 'forcaDe'].map(linha).join('\n')}
${pega('const OBJETIVOS=', 'const camposModelo')}${pega('function parados', '/* Lê S;')}
return {fichaModelo,parados,DIAS}`)();

test('conta quem continua, só entre quem já teve tempo', () => {
  const c = (criado, registrou, mais = {}) => ({ criado, registrou, papel: 'aluno', ...mais });
  const t = resume([c('2026-12-01', ['2026-12-01', '2026-12-23'], { ficha: 'modelo' }), c('2026-12-01', ['2026-12-02']), c('2026-12-28', [], { papel: 'treinador' }), { registrou: [] }], '2026-12-30');
  assert.deepEqual([t.contas, t.treinadores, t.comFicha, t.registraram], [3, 1, 1, 2]);
  assert.deepEqual(t.semanas.map(s => [s.ativas, s.de]), [[2, 2], [0, 2], [0, 2], [1, 2]]);
});
test('todo modelo tem os treinos pedidos e as corridas pedidas', () => {
  for (const dias of [2, 3, 4]) for (const obj of ['massa', 'forca', 'corrida']) for (const n of [0, 1, 2, 3]) {
    const f = fichaModelo(dias, obj, n), treinos = DIAS.filter(d => f.dias[d].sessao);
    assert.equal(treinos.length, dias);
    assert.equal(DIAS.filter(d => f.dias[d].corrida).length, n, `${dias} dias, ${n} corridas`);
    assert.ok(DIAS.some(d => !f.dias[d].sessao && !f.dias[d].corrida), 'sobra um dia de descanso');
    assert.ok(treinos.every(d => f.exercicios.filter(e => e.dia === d).length >= 4));
    assert.equal(new Set(f.exercicios.map(e => e.id)).size, f.exercicios.length);
    assert.ok(f.exercicios.every(e => e.series && e.reps && e.descanso));
  }
});
test('estagnado: quatro treinos em três semanas sem superar o primeiro', () => {
  const r = (data, carga, reps = '10/10/10') => ({ data, ex: 'Supino', carga, reps: reps.split('/') }), d = ['2026-12-05', '2026-12-12', '2026-12-19', '2026-12-26'];
  assert.deepEqual(parados(d.map(x => r(x, '30')), '2026-12-30'), ['Supino']);
  assert.deepEqual(parados(d.map((x, i) => r(x, i === 2 ? '32' : '30')), '2026-12-30'), []);
  assert.deepEqual(parados(d.slice(1).map(x => r(x, '30')), '2026-12-30'), []);
  assert.deepEqual(parados(d.map(x => r(x, '30')), '2027-01-20'), []);
});
test('publica as regras e só os arquivos do app', async () => {
  const vistos = [], pede = async (n, url, m, corpo) => { vistos.push([m, url, corpo]);
    return url.endsWith('/versions') ? { name: 'sites/x/versions/1' } : url.includes('populateFiles') ? { uploadUrl: 'https://up', uploadRequiredHashes: Object.values(corpo.files).slice(0, 1) } : { name: 'projects/x/rulesets/1' }; };
  await publicaRegras('x', pede);
  assert.match(vistos[0][2].source.files[0].content, /rules_version/);
  assert.equal(vistos[1][2].release.rulesetName, 'projects/x/rulesets/1');
  const enviados = [];
  assert.equal(await publicaSite('x', pede, async (u, b) => enviados.push([u, b.length])), 1);
  assert.deepEqual(Object.keys(vistos.find(v => v[1].includes('populateFiles'))[2].files).length, 6);
  assert.equal(enviados.length, 1);
});
