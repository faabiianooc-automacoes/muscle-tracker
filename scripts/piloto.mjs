/* Totais do piloto. O log é público: só números, nunca nomes, códigos de conta ou datas de uma pessoa. */
import { pathToFileURL } from 'node:url';
import { chama, tokenGoogle } from './garmin-sync.mjs';

const dia = 864e5, lista = c => (c?.arrayValue?.values ?? []).map(v => v.stringValue).filter(Boolean);
/* Semana 1 são os 7 primeiros dias da conta. Só entram na conta da semana N as contas que já passaram por ela inteira. */
export function resume(contas, hoje) {
  const idade = (d, criado) => Math.floor((Date.parse(d) - Date.parse(criado)) / dia), semana = (c, n) => c.registrou.some(d => { const i = idade(d, c.criado); return i >= (n - 1) * 7 && i < n * 7; });
  const validas = contas.filter(c => c.criado);
  return {
    contas: validas.length, treinadores: validas.filter(c => c.papel === 'treinador').length,
    comFicha: validas.filter(c => c.ficha).length, registraram: validas.filter(c => c.registrou.length).length,
    semanas: [1, 2, 3, 4].map(n => { const l = validas.filter(c => idade(hoje, c.criado) >= n * 7); return { n, de: l.length, ativas: l.filter(c => semana(c, n)).length }; }),
  };
}
async function principal() {
  const json = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!json?.trim()) throw new Error('Falta o segredo FIREBASE_SERVICE_ACCOUNT. Veja o README.');
  const conta = JSON.parse(json), token = await tokenGoogle(conta), contas = [];
  for (let p = ''; p !== undefined;) {
    const r = await (await chama('Firestore (uso)', `https://firestore.googleapis.com/v1/projects/${conta.project_id}/databases/(default)/documents/uso?pageSize=300${p && '&pageToken=' + encodeURIComponent(p)}`, { headers: { Authorization: 'Bearer ' + token } })).json();
    contas.push(...(r.documents ?? []).map(({ fields: f = {} }) => ({ criado: f.criado?.stringValue, papel: f.papel?.stringValue, ficha: f.ficha?.stringValue, registrou: lista(f.registrou) }))); p = r.nextPageToken;
  }
  const t = resume(contas, new Date().toISOString().slice(0, 10));
  console.log(`Contas: ${t.contas} (treinadores: ${t.treinadores}). Criaram a ficha: ${t.comFicha}. Registraram treino: ${t.registraram}.`);
  t.semanas.forEach(s => console.log(`Semana ${s.n}: ${s.ativas} de ${s.de} registraram treino.`));
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href)
  principal().catch(e => { console.error('::error::' + e.message); process.exitCode = 1; });
