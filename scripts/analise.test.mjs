/* Testa a análise da semana direto do index.html, com dados inventados. Rodar: node --test scripts/analise.test.mjs */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const pega=(de,ate)=>{const i=html.indexOf(de),j=html.indexOf(ate,i);assert.ok(i>=0&&j>i,'trecho não encontrado: '+de);return html.slice(i,j)};
const linhaDe=n=>pega(`const ${n}=`,'\n');
const {analisa,somaDias}=new Function(`${['DIAS','hoje','diaDe','numero','br','doisD','somaDias','conta_','juntaNomes'].map(linhaDe).join('\n')}
${pega('function progressao','/* tira cerca de um quarto')}
${pega('/* ---------- análise da semana','/* lê o app e chama')}
${pega('function parados','/* Lê S;')}
return {analisa,somaDias}`)();

const H='2026-12-16'; /* quarta */
const d=n=>somaDias(H,-n);
const ex=(nome,dia='Quarta')=>({nome,dia,series:'3',reps:'8–10',intensidade:'2 RIR',etapa:''});
const r=(n,nome,reps,carga='30')=>({data:d(n),ex:nome,carga,reps:reps.split('/'),rir:'2'});
const noites=(n0,n1,horas,nota)=>Array.from({length:n1-n0+1},(_,i)=>({data:d(n0+i),tempoS:horas*3600,nota}));
const queda=nome=>[r(16,nome,'10/10/9'),r(9,nome,'10/9/9'),r(2,nome,'9/9/8')];
const roda=o=>analisa({regs:[],exercicios:[],sono:[],medidas:[],cardios:[],hojeForca:false,hojeCorrida:false,...o},H);
const titulos=a=>a.itens.map(x=>x.t);

test('sem dados não diz nada',()=>{const a=roda({});assert.deepEqual([a.itens,a.dados,a.segura],[[],[],null])});
test('funciona só com cargas, sem sono, peso nem cardio',()=>{
  const a=roda({regs:[r(3,'Supino','10/10/10')],exercicios:[ex('Supino')],hojeForca:true});
  assert.deepEqual(titulos(a),['Aumente a carga em Supino']);assert.equal(a.segura,null);assert.deepEqual(a.dados.map(x=>x.n),['Cargas']);
});
test('noite ruim segura a carga dos exercícios de hoje, não a dos outros dias',()=>{
  const o={regs:[r(3,'Supino','10/10/10'),r(3,'Remada','10/10/10')],exercicios:[ex('Supino'),ex('Remada','Sexta')],sono:[{data:H,tempoS:5.5*3600,nota:70},...noites(1,34,7.5,75)],hojeForca:true};
  const a=roda(o);assert.deepEqual(titulos(a),['Segure a carga hoje','Aumente a carga em Remada']);assert.equal(a.segura.tudo,false);
  assert.equal(roda({...o,hojeForca:false}).segura,null);
  assert.equal(titulos(roda({...o,hojeForca:false,hojeCorrida:true}))[0],'Deixe a corrida de hoje leve');
});
test('nota baixa só avisa quando foge do normal da pessoa',()=>{
  const com=n=>roda({sono:[{data:H,tempoS:7.5*3600,nota:55},...noites(1,34,7.5,n)],hojeForca:true}).segura;
  assert.ok(com(70));assert.equal(com(58),null);
});
test('noite de ontem não vale como a de hoje',()=>{
  assert.equal(roda({sono:[{data:d(1),tempoS:4*3600,nota:30},...noites(2,34,7.5,75)],hojeForca:true}).segura,null);
});
test('sono pior na semana, pela nota, com o tempo igual',()=>{
  const a=roda({sono:[...noites(0,6,7.8,64),...noites(7,34,7.8,74)]});
  assert.deepEqual(titulos(a),['Cuide do sono nesta semana']);assert.match(a.itens[0].x,/caiu de 74 para 64/);
  assert.deepEqual(titulos(roda({sono:[...noites(0,2,7.8,64),...noites(7,34,7.8,74)]})),[]);
});
test('sono pior e exercício em queda seguram todas as cargas',()=>{
  const a=roda({regs:[...queda('Supino'),r(3,'Remada','10/10/10')],exercicios:[ex('Supino'),ex('Remada','Sexta')],sono:[...noites(0,6,6,60),...noites(7,34,7.5,75)],hojeForca:true});
  assert.equal(a.segura.tudo,true);assert.deepEqual(titulos(a),['Não aumente nenhuma carga por enquanto']);
});
test('na semana leve não há ordem de carga',()=>{
  const a=roda({regs:[...queda('Supino'),...queda('Remada'),r(3,'Rosca','10/10/10')],exercicios:['Supino','Remada','Rosca'].map(x=>ex(x)),sono:[{data:H,tempoS:4*3600,nota:40},...noites(1,34,7.5,75)],hojeForca:true});
  assert.ok(a.rec.semana);assert.equal(a.segura,null);assert.deepEqual(titulos(a),[]);
});
test('peso: só a queda rápida e com medidas suficientes avisa',()=>{
  const m=(...l)=>roda({medidas:l.map(([n,peso])=>({data:d(n),peso}))});
  assert.deepEqual(titulos(m([21,80],[14,79],[7,78],[0,77])),['Vá mais devagar na perda de peso']);
  assert.deepEqual(titulos(m([21,80],[14,79.8],[7,79.5],[0,79.4])),[]);
  assert.deepEqual(titulos(m([7,80],[0,77])),[]);
  assert.match(m([21,80],[14,80],[0,80]).dados[0].x,/estável/);
  assert.equal(roda({medidas:[{data:H,cintura:80}]}).dados.length,0);
});
test('corrida: salto acima da maior dos 30 dias',()=>{
  const c=(n,km)=>({data:d(n),s:km*360,km,corrida:true}),base=[c(10,8),c(14,8),c(20,8)];
  assert.deepEqual(titulos(roda({cardios:[c(2,12),...base]})),['Não alongue mais a corrida nesta semana']);
  assert.deepEqual(titulos(roda({cardios:[c(2,8.5),...base]})),[]);
  assert.deepEqual(titulos(roda({cardios:[c(2,12),c(10,8)]})),[]);
});
test('volume de cardio alto só avisa junto com sono ou desempenho pior',()=>{
  const c=(n,min)=>({data:d(n),s:min*60,km:0}),cardios=[c(1,90),c(3,90),c(9,60),c(16,60),c(23,60),c(30,60)];
  assert.deepEqual(titulos(roda({cardios})),[]);
  assert.deepEqual(titulos(roda({cardios,regs:queda('Supino'),exercicios:[ex('Supino')]})),['Pegue mais leve em Supino','Volte o cardio ao seu normal']);
});
