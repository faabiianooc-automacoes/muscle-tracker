/* Testa firestore.rules no emulador. Rodar: cd testes-regras && npm install && npm test */
import test, { before, after, beforeEach } from 'node:test';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, deleteDoc, writeBatch, collection, getDocs, query, where, Timestamp } from 'firebase/firestore';

let env;
const de = uid => env.authenticatedContext(uid).firestore();
const DIAS = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];
const ficha = () => ({ titulo: 'x', subtitulo: '', dias: Object.fromEntries(DIAS.map(d => [d, { sessao: '', corrida: '', obs: '' }])), exercicios: [], guia: [] });
const reg = () => ({ id: 'r1', data: '2026-12-30', ex: 'Leg press', reps: ['10'], carga: '100' });
const daqui = dias => Timestamp.fromMillis(Date.now() + dias * 864e5);
const COD = 'AbCdEfGhJkMnPqRsTuVw';
const convite = (uid, papel, dias = 7) => ({ de: uid, nome: 'Nome ' + uid, papel, expira: daqui(dias) });
const vinculo = (t, a, c = COD) => ({ treinador: t, aluno: a, nomeTreinador: 'Nome ' + t, nomeAluno: 'Nome ' + a, convite: c, desde: '2026-12-30' });
const semRegras = f => env.withSecurityRulesDisabled(c => f(c.firestore()));
const aceita = (db, v, c = COD) => { const b = writeBatch(db); b.set(doc(db, 'vinculos', v.treinador + '_' + v.aluno), v); b.delete(doc(db, 'convites', c)); return b.commit(); };

before(async () => { env = await initializeTestEnvironment({ projectId: 'demo-treino', firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8') } }); });
after(() => env.cleanup());
beforeEach(() => env.clearFirestore());

test('cada pessoa grava e lê só o que é dela', async () => {
  const ana = de('ana'), beto = de('beto'), fora = env.unauthenticatedContext().firestore();
  await assertSucceeds(setDoc(doc(ana, 'usuarios/ana'), { nome: 'Ana', treinador: false, consentimento: { versao: 1 }, criado: '2026-12-30' }));
  await assertSucceeds(setDoc(doc(ana, 'usuarios/ana/ficha/atual'), ficha()));
  await assertSucceeds(setDoc(doc(ana, 'usuarios/ana/registros/r1'), reg()));
  for (const db of [beto, fora]) {
    await assertFails(getDoc(doc(db, 'usuarios/ana')));
    await assertFails(getDoc(doc(db, 'usuarios/ana/ficha/atual')));
    await assertFails(getDocs(collection(db, 'usuarios/ana/registros')));
    await assertFails(setDoc(doc(db, 'usuarios/ana/ficha/atual'), ficha()));
    await assertFails(setDoc(doc(db, 'usuarios/ana/registros/r2'), reg()));
    await assertFails(getDocs(collection(db, 'usuarios')));
    await assertFails(getDoc(doc(db, 'uso/ana')));
  }
});
test('metas: só a própria pessoa grava, dentro dos limites', async () => {
  const ana = de('ana'), ref = doc(ana, 'usuarios/ana'), grava = metas => updateDoc(ref, { metas });
  await assertSucceeds(setDoc(ref, { nome: 'Ana', treinador: false, consentimento: { versao: 1 }, criado: '2026-12-30' }));
  for (const m of [{ forca: { semana: 4, mes: 16, ano: 200 }, cardio: { semana: 3 } }, { cardio: { semana: 21, mes: 93, ano: 1098 } }, {}]) await assertSucceeds(grava(m));
  await assertSucceeds(updateDoc(ref, { nome: 'Ana Maria' }));
  for (const m of [{ forca: { semana: 8 } }, { forca: { mes: 0 } }, { cardio: { semana: 22 } }, { cardio: { ano: 1099 } }, { cardio: { semana: 2.5 } }, { cardio: { semana: '3' } }, { cardio: { dia: 1 } }, { ioga: { semana: 1 } }, { forca: 3 }, 'x']) await assertFails(grava(m));
  await assertFails(updateDoc(doc(de('beto'), 'usuarios/ana'), { metas: {} }));
});
test('formatos que quebrariam a tela são recusados', async () => {
  const ana = de('ana');
  await assertFails(setDoc(doc(ana, 'usuarios/ana/ficha/atual'), { ...ficha(), dias: {} }));
  await assertFails(setDoc(doc(ana, 'usuarios/ana/registros/r1'), { ...reg(), data: '<img src=x>' }));
  await assertFails(setDoc(doc(ana, 'usuarios/ana/sync/garmin'), { ids: [] }));
});
for (const [quem, papel, outro] of [['tina', 'treinador', 'ana'], ['ana', 'aluno', 'tina']])
  test(`convite de ${papel}: a outra pessoa aceita e o treinador passa a ver`, async () => {
    await assertSucceeds(setDoc(doc(de(quem), 'convites', COD), convite(quem, papel)));
    await assertSucceeds(getDoc(doc(de(outro), 'convites', COD)));
    await assertSucceeds(aceita(de(outro), vinculo('tina', 'ana')));
    await semRegras(async db => { await setDoc(doc(db, 'usuarios/ana/ficha/atual'), ficha()); await setDoc(doc(db, 'usuarios/ana/registros/r1'), reg()); });
    const tina = de('tina');
    await assertSucceeds(getDoc(doc(tina, 'usuarios/ana/ficha/atual')));
    await assertSucceeds(getDocs(query(collection(tina, 'usuarios/ana/registros'), where('data', '>=', '2026-11-01'))));
    await assertSucceeds(setDoc(doc(tina, 'usuarios/ana/ficha/atual'), ficha()));
    await assertFails(setDoc(doc(tina, 'usuarios/ana/registros/r1'), reg()));
    await assertFails(deleteDoc(doc(tina, 'usuarios/ana/registros/r1')));
    await assertFails(deleteDoc(doc(tina, 'usuarios/ana/ficha/atual')));
    await assertFails(getDoc(doc(tina, 'usuarios/ana')));
    /* o aluno não vê nada do treinador */
    await assertFails(getDoc(doc(de('ana'), 'usuarios/tina/ficha/atual')));
    /* desfazer corta o acesso na hora */
    await assertSucceeds(deleteDoc(doc(de('ana'), 'vinculos/tina_ana')));
    await assertFails(getDoc(doc(tina, 'usuarios/ana/ficha/atual')));
  });
test('ninguém se vincula sem o convite da outra pessoa', async () => {
  const mau = de('mau');
  await assertFails(setDoc(doc(mau, 'vinculos/mau_ana'), vinculo('mau', 'ana')));
  await setDoc(doc(mau, 'convites', COD), convite('mau', 'treinador'));
  await assertFails(aceita(mau, vinculo('mau', 'ana')));
  await assertFails(setDoc(doc(mau, 'convites/BbCdEfGhJkMnPqRsTuVw'), convite('ana', 'aluno')));
});
test('convite de treinador não vira acesso ao próprio treinador', async () => {
  await setDoc(doc(de('tina'), 'convites', COD), convite('tina', 'treinador'));
  await assertFails(aceita(de('mau'), vinculo('mau', 'tina')));
});
test('convite vale uma vez, vence e não pode ser listado', async () => {
  await setDoc(doc(de('tina'), 'convites', COD), convite('tina', 'treinador'));
  await assertFails(getDocs(collection(de('mau'), 'convites')));
  await assertFails(deleteDoc(doc(de('mau'), 'convites', COD)));
  /* sem apagar o convite no mesmo lote, não vale */
  await assertFails(setDoc(doc(de('ana'), 'vinculos/tina_ana'), vinculo('tina', 'ana')));
  await assertSucceeds(aceita(de('ana'), vinculo('tina', 'ana')));
  await assertFails(aceita(de('beto'), vinculo('tina', 'beto')));
  await semRegras(db => setDoc(doc(db, 'convites', COD), convite('tina', 'treinador', -1)));
  await assertFails(aceita(de('beto'), vinculo('tina', 'beto')));
  await assertFails(getDoc(doc(de('beto'), 'convites', COD)));
});
test('vínculos aparecem só para as duas pessoas', async () => {
  await semRegras(db => setDoc(doc(db, 'vinculos/tina_ana'), vinculo('tina', 'ana')));
  await assertSucceeds(getDocs(query(collection(de('tina'), 'vinculos'), where('treinador', '==', 'tina'))));
  await assertSucceeds(getDocs(query(collection(de('ana'), 'vinculos'), where('aluno', '==', 'ana'))));
  await assertFails(getDocs(query(collection(de('mau'), 'vinculos'), where('aluno', '==', 'ana'))));
  await assertFails(deleteDoc(doc(de('mau'), 'vinculos/tina_ana')));
  await assertFails(setDoc(doc(de('tina'), 'vinculos/tina_ana'), { ...vinculo('tina', 'ana'), nomeAluno: 'Outra' }));
});
test('modelos são só do treinador que os guardou', async () => {
  await assertSucceeds(setDoc(doc(de('tina'), 'usuarios/tina/modelos/m1'), { nome: 'A', criado: '2026-12-30', ficha: ficha() }));
  await assertFails(getDocs(collection(de('ana'), 'usuarios/tina/modelos')));
});
test('peso e medidas são só da própria pessoa, nem o treinador vê', async () => {
  const m = { id: '2026-12-30', data: '2026-12-30', tipo: 'medida', peso: 82.4, gordura: 18, basal: 1850, obs: '' }, ref = (db, id = m.id) => doc(db, 'usuarios/ana/medidas', id);
  await semRegras(db => setDoc(doc(db, 'vinculos/tina_ana'), vinculo('tina', 'ana')));
  await assertSucceeds(setDoc(ref(de('ana')), m));
  const { gordura, basal, ...soPeso } = m;
  await assertSucceeds(setDoc(ref(de('ana')), soPeso));
  await assertSucceeds(getDocs(collection(de('ana'), 'usuarios/ana/medidas')));
  for (const u of ['tina', 'beto']) {
    await assertFails(getDoc(ref(de(u))));
    await assertFails(getDocs(collection(de(u), 'usuarios/ana/medidas')));
    await assertFails(setDoc(ref(de(u)), m));
  }
  const fita = { id: m.id, data: m.data, tipo: 'medida', obs: '', cintura: 84.5, peito: 100, braco: 36, coxa: 56, quadril: 98 };
  await assertSucceeds(setDoc(ref(de('ana')), fita));
  await assertSucceeds(setDoc(ref(de('ana')), { ...m, ...fita }));
  await assertFails(setDoc(ref(de('ana')), { ...fita, cintura: 840 }));
  const { peso, ...vazia } = soPeso;
  for (const ruim of [vazia, { ...m, peso: '82' }, { ...m, peso: 900 }, { ...m, data: '2026-12-29' }, { ...m, outro: 1 }]) await assertFails(setDoc(ref(de('ana')), ruim));
  await assertSucceeds(deleteDoc(ref(de('ana'))));
});
test('sono é só da própria pessoa, e só a sincronização grava', async () => {
  const n = { data: '2026-12-30', tipo: 'sono', tempoS: 27000 }, ref = (db, id = '2026-12-30') => doc(db, 'usuarios/ana/sono', id);
  await semRegras(async db => { await setDoc(doc(db, 'vinculos/tina_ana'), vinculo('tina', 'ana')); await setDoc(ref(db), n); });
  await assertSucceeds(getDocs(collection(de('ana'), 'usuarios/ana/sono')));
  await assertFails(setDoc(ref(de('ana'), '2026-12-29'), n));
  for (const u of ['tina', 'beto']) {
    await assertFails(getDoc(ref(de(u))));
    await assertFails(getDocs(collection(de(u), 'usuarios/ana/sono')));
    await assertFails(deleteDoc(ref(de(u))));
  }
  await assertSucceeds(deleteDoc(ref(de('ana'))));
});
