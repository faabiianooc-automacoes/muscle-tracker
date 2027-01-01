/* Testa a contagem das metas direto do index.html. Rodar: node --test scripts/metas.test.mjs */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const linha=n=>{const i=html.indexOf(`const ${n}=`);assert.ok(i>=0,n);return html.slice(i,html.indexOf('\n',i))};
const i=html.indexOf('/* ---------- metas ----------'),j=html.indexOf('function vMetas',i);assert.ok(i>=0&&j>i);
const {contaMetas,leMeta,contaCardio}=new Function(['esporteDe','DIAS','diaDe','doisD','somaDias','segundaDe'].map(linha).join('\n')+html.slice(html.indexOf('const ESPORTES='),html.indexOf('const esporteDe='))+html.slice(i,j)+'return {contaMetas,leMeta,contaCardio}')();

test('musculação conta uma vez por dia e cardio conta cada registro, na semana, no mês e no ano do calendário',()=>{
  /* 2027-01-01 é sexta: a semana vai de 28/12 a 03/01 */
  const c=contaMetas({forca:['2026-12-27','2026-12-28','2026-12-30','2027-01-01','2027-01-01'],cardio:['2027-01-01','2027-01-01','2026-12-29']},{forca:{semana:4,mes:1,ano:200}},'2027-01-01');
  assert.deepEqual(c.forca,{semana:{feitos:3,meta:4,falta:1},mes:{feitos:1,meta:1,falta:0},ano:{feitos:1,meta:200,falta:199}});
  assert.deepEqual(c.cardio.semana,{feitos:3,meta:null,falta:null});
});
test('cardio é qualquer tipo, menos ioga e parecidos',()=>{
  for(const e of ['walking','treadmill_running','soccer','tipo_novo'])assert.ok(contaCardio({esporte:e,origem:'garmin'}),e);
  for(const e of ['yoga','pilates','breathwork','meditation','mobility'])assert.ok(!contaCardio({esporte:e,origem:'garmin'}),e);
});
test('passar da meta não deixa falta negativa',()=>assert.equal(contaMetas({forca:['2026-12-28','2026-12-29'],cardio:[]},{forca:{semana:1}},'2026-12-30').forca.semana.falta,0));
test('lê o número digitado',()=>{
  assert.equal(leMeta('',7),null);assert.equal(leMeta('4',7),4);
  for(const t of ['0','8','-1','2,5','x'])assert.ok(Number.isNaN(leMeta(t,7)),t);
});
