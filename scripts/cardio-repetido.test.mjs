/* Confere o aviso de cardio que o Garmin já trouxe e se a regra do app é a mesma da sincronização. Rodar: node --test scripts/cardio-repetido.test.mjs */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mesma} from './garmin-sync.mjs';

const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const i=html.indexOf('/* ---------- cardio repetido'),j=html.indexOf('const ESFORCO=',i);assert.ok(i>=0&&j>i);
const {mesmoCardio,doGarminIgual}=new Function(html.slice(i,j)+'return {mesmoCardio,doGarminIgual}')();

const corrida=(distanciaM,tempoS,o={})=>({tipo:'corrida',data:'2026-12-27',distanciaM,tempoS,...o});
const ativ=(esporte,distanciaM,tempoS,o={})=>({tipo:'atividade',esporte,data:'2026-12-27',distanciaM,tempoS,...o});
const g={origem:'garmin'};

test('acha o do Garmin parecido e ignora o que é diferente',()=>{
  const regs=[{ex:'Supino',data:'2026-12-27',reps:[]},{tipo:'forca',data:'2026-12-27',tempoS:1800,...g},corrida(8000,2900,g)];
  const acha=x=>!!doGarminIgual(x,regs);
  assert.ok(acha(corrida(8700,4000)));
  assert.ok(!acha(corrida(8900,2900)));
  assert.ok(!acha(corrida(8000,2900,{data:'2026-12-28'})));
  assert.ok(!acha(ativ('cycling',8000,2900)));
  assert.ok(acha(ativ('running',0,3400)));
  assert.ok(!acha(ativ('running',0,3600)));
});
test('só compara com o que veio do Garmin',()=>assert.equal(doGarminIgual(corrida(8000,2900),[corrida(8000,2900,{origem:'manual'})]),undefined));
test('o app e a sincronização usam a mesma regra',()=>{
  const tipos=['running','treadmill_running','trail_running','walking','casual_walking','hiking','cycling','indoor_cycling','road_biking','virtual_ride','e_bike_fitness','swimming','lap_swimming','rowing','indoor_rowing','stair_climbing','elliptical','jump_rope','hiit','indoor_cardio','yoga'];
  const l=[];
  for(const [m,s] of [[0,1800],[5000,1800],[5500,2160],[5501,2161],[4500,1440]]){if(m)l.push(corrida(m,s));tipos.forEach(t=>l.push(ativ(t,m,s)))}
  let iguais=0;
  for(const a of l)for(const b of l){const x=mesmoCardio(a,b);assert.equal(x,mesma(a,b),JSON.stringify([a,b]));iguais+=x}
  assert.ok(iguais>l.length);
});
