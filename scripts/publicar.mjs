/* Publica as regras do Firestore ou o app no Firebase Hosting, com a conta de serviço do projeto.
   Uso: node scripts/publicar.mjs regras | site
   O repositório é público, e os logs também: nunca imprima a conta nem as respostas das APIs. */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { pathToFileURL } from 'node:url';
import { chama, tokenGoogle } from './garmin-sync.mjs';

const ARQUIVOS = ['index.html', 'sw.js', 'manifest.webmanifest', 'icone-180.png', 'icone-192.png', 'icone-512.png', 'titulos.woff2'];
const le = f => readFileSync(new URL('../' + f, import.meta.url));

export async function publicaRegras(projeto, pede) {
  const base = `https://firebaserules.googleapis.com/v1/projects/${projeto}`, name = `projects/${projeto}/releases/cloud.firestore`;
  const { name: rulesetName } = await pede('Regras (envio)', base + '/rulesets', 'POST',
    { source: { files: [{ name: 'firestore.rules', content: le('firestore.rules').toString() }] } });
  try { await pede('Regras (publicação)', `${base}/releases/cloud.firestore`, 'PATCH', { release: { name, rulesetName } }); }
  catch (e) { if (e.status !== 404) throw e; await pede('Regras (publicação)', base + '/releases', 'POST', { name, rulesetName }); }
}
export async function publicaSite(site, pede, envia) {
  const base = 'https://firebasehosting.googleapis.com/v1beta1/', semCache = [{ glob: '**', headers: { 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' } }];
  const { name: versao } = await pede('Site (versão)', `${base}sites/${site}/versions`, 'POST', { config: { headers: semCache } });
  const porHash = new Map(), files = {};
  for (const f of ARQUIVOS) { const z = gzipSync(le(f), { level: 9 }), h = createHash('sha256').update(z).digest('hex'); porHash.set(h, z); files['/' + f] = h; }
  const { uploadRequiredHashes = [], uploadUrl } = await pede('Site (lista)', `${base}${versao}:populateFiles`, 'POST', { files });
  for (const h of uploadRequiredHashes) await envia(`${uploadUrl}/${h}`, porHash.get(h));
  await pede('Site (fechamento)', `${base}${versao}?update_mask=status`, 'PATCH', { status: 'FINALIZED' });
  await pede('Site (publicação)', `${base}sites/${site}/releases?versionName=${encodeURIComponent(versao)}`, 'POST', {});
  return uploadRequiredHashes.length;
}
async function principal() {
  const oQue = process.argv[2], json = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!['regras', 'site'].includes(oQue)) throw new Error('Diga o que publicar: regras ou site.');
  if (!json?.trim()) throw new Error('Falta o segredo FIREBASE_SERVICE_ACCOUNT. Veja o README.');
  const conta = JSON.parse(json), token = await tokenGoogle(conta, 'https://www.googleapis.com/auth/cloud-platform'), auth = { Authorization: 'Bearer ' + token };
  const pede = async (nome, url, method, corpo) => (await chama(nome, url, { method, headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) })).json();
  try {
    if (oQue === 'regras') { await publicaRegras(conta.project_id, pede); console.log('Regras do Firestore publicadas.'); return; }
    const n = await publicaSite(conta.project_id, pede, (url, body) => chama('Site (arquivo)', url, { method: 'POST', headers: { ...auth, 'Content-Type': 'application/octet-stream' }, body }));
    console.log(`App publicado em https://${conta.project_id}.web.app (${n} arquivos novos).`);
  } catch (e) {
    if (e.status === 403) e.message += oQue === 'site' ? '. Falta permissão: no Google Cloud, em IAM, dê à conta de serviço o papel "Administrador do Firebase Hosting".' : '. Falta permissão: no Google Cloud, em IAM, dê à conta de serviço o papel "Administrador do Firebase Rules".';
    if (e.status === 404 && oQue === 'site') e.message += '. Ative o Hosting uma vez no console do Firebase.';
    throw e;
  }
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href)
  principal().catch(e => { console.error('::error::' + e.message); process.exitCode = 1; });
