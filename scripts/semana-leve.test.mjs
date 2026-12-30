/* Testa a regra da semana leve direto do index.html. Rodar: node --test scripts/semana-leve.test.mjs */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const pega=(de,ate)=>{const i=html.indexOf(de),j=html.indexOf(ate,i);assert.ok(i>=0&&j>i,'trecho não encontrado: '+de);return html.slice(i,j)};
const linhaDe=n=>pega(`const ${n}=`,'\n');
const {recuperacao,caiu}=new Function(`${linhaDe('hoje')}\n${linhaDe('numero')}\n${linhaDe('doisD')}\n${linhaDe('somaDias')}
${pega('/* ---------- semana leve','/* tira cerca de um quarto')}
return {recuperacao,caiu}`)();
const r=(data,ex,carga,reps,mais={})=>({data,ex,carga,reps:reps.split('/'),rir:'',...mais});
const queda=(ex,d=['2026-12-01','2026-12-08','2026-12-15'])=>[r(d[0],ex,'30','10/10/10'),r(d[1],ex,'30','10/10/9'),r(d[2],ex,'30','10/9/8')];

test('uma queda só não avisa',()=>{
  const x=recuperacao(queda('Supino').slice(0,2),'2026-12-09');
  assert.equal(x.exs.size,0);assert.equal(x.semana,null);
});
test('duas quedas em um exercício avisam só nele, por 14 dias',()=>{
  const x=recuperacao(queda('Supino'),'2026-12-15');
  assert.deepEqual([...x.exs],['Supino']);assert.equal(x.semana,null);
  assert.equal(recuperacao(queda('Supino'),'2026-12-29').exs.size,1);
  assert.equal(recuperacao(queda('Supino'),'2026-12-30').exs.size,0);
});
test('dois exercícios em queda abrem a semana leve por 7 dias, sem aviso depois',()=>{
  const l=[...queda('Supino'),...queda('Remada',['2026-12-04','2026-12-11','2026-12-18'])];
  const x=recuperacao(l,'2026-12-18');
  assert.equal(x.semana.ate,'2026-12-25');assert.deepEqual(x.semana.exs.sort(),['Remada','Supino']);
  assert.ok(recuperacao(l,'2026-12-25').semana);
  const y=recuperacao(l,'2026-12-26');assert.equal(y.semana,null);assert.equal(y.exs.size,0);
});
test('treinar mais leve na semana leve não conta como queda',()=>{
  const l=[...queda('Supino'),...queda('Remada'),r('2026-12-22','Supino','24','8/8'),r('2026-12-29','Supino','30','9/9/9')];
  assert.equal(recuperacao(l,'2026-12-29').exs.size,0);
});
test('a sessão aliviada depois do aviso encerra o aviso; outra queda igual não',()=>{
  assert.equal(recuperacao([...queda('Supino'),r('2026-12-22','Supino','30','8/8')],'2026-12-22').exs.size,0);
  assert.equal(recuperacao([...queda('Supino'),r('2026-12-22','Supino','30','9/8/8')],'2026-12-22').exs.size,1);
});
test('melhorar ou repetir o resultado encerra o aviso',()=>{
  assert.equal(recuperacao([...queda('Supino'),r('2026-12-22','Supino','30','10/9/8')],'2026-12-22').exs.size,0);
});
test('subir a carga com menos repetições não é queda',()=>{
  assert.equal(caiu(r('','x','30','12/12/12'),r('','x','32','6/6/6')),false);
});
test('reduzir a carga só é queda se as repetições não compensarem',()=>{
  assert.equal(caiu(r('','x','30','8/8'),r('','x','28','8/8')),true);
  assert.equal(caiu(r('','x','30','6/6'),r('','x','28','12/12')),false);
});
test('menos séries, ou RIR maior que explica a diferença, não é queda',()=>{
  assert.equal(caiu(r('','x','30','10/10/10'),r('','x','30','10/10')),false);
  assert.equal(caiu(r('','x','30','10/10',{rir:'1'}),r('','x','30','10/9',{rir:'2'})),false);
  assert.equal(caiu(r('','x','30','10/10',{rir:'2'}),r('','x','30','10/9',{rir:'2'})),true);
});
test('carga em texto só compara com o mesmo texto, e registro vazio é ignorado',()=>{
  assert.equal(caiu(r('','x','Placa 7','10/10'),r('','x','placa 7','10/8')),true);
  assert.equal(caiu(r('','x','Placa 7','10/10'),r('','x','30','8/8')),false);
  assert.equal(recuperacao([...queda('Supino'),r('2026-12-16','Supino','','//')],'2026-12-16').exs.size,1);
});
test('carga por série é comparada série a série',()=>{
  assert.equal(caiu(r('','x','30','10/10',{cargas:['30','28']}),r('','x','30','10/10',{cargas:['30','26']})),true);
  assert.equal(caiu(r('','x','30','10/10',{cargas:['30','28']}),r('','x','30','10/8',{cargas:['30','30']})),false);
  assert.equal(caiu(r('','x','30','10/10'),r('','x','30','10/8',{cargas:['30','']})),false);
});
test('volta depois de mais de 3 semanas parado não conta',()=>{
  assert.equal(recuperacao(queda('Supino',['2026-11-01','2026-11-08','2026-12-15']),'2026-12-15').exs.size,0);
});
