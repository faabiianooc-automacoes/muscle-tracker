/* Testa a metodologia por etapas direto do index.html. Rodar: node --test scripts/etapas.test.mjs */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const pega=(de,ate)=>{const i=html.indexOf(de),j=html.indexOf(ate,i);assert.ok(i>=0&&j>i,'trecho não encontrado: '+de);return html.slice(i,j)};
const linhaDe=n=>html.slice(html.search(new RegExp(`^const ${n} ?=`,'m'))).split('\n')[0];
const m=new Function(`let dia='Segunda',S={exercicios:[]},n=0;const uid=()=>'x'+n++,copia=o=>JSON.parse(JSON.stringify(o)),conta_=(n,a,b)=>n+' '+(n===1?a:b);
${linhaDe('PADRAO')}
${pega('const ETAPAS=','\nconst DIAS=')}
${linhaDe('DIAS')}
${pega('function segDescanso','\n}')}
}
${pega('const OBJETIVOS=','const avisoMonta')}
${pega('function moveEx','\n}')}
}
return {moveEx,fichaModelo,GRUPOS,exEtapa,separaEtapas,etapasDe,tipoDe,minutos,DIAS,ORDEM:ETAPAS.map(x=>x[0]),ordemEt}`)();
const min=t=>+/\d+/.exec(t)[0];

test('toda sessão dos modelos tem um só prioritário e todo exercício tem etapa',()=>{
  for(const obj of ['etapas','massa','forca','corrida'])for(const dias of [2,3,4]){
    const f=m.fichaModelo(dias,obj,2);
    for(const d of m.DIAS){const l=f.exercicios.filter(e=>e.dia===d);if(!l.length)continue;
      assert.equal(l.filter(e=>e.etapa==='Prioritário').length,1,`${obj} ${dias} ${d}`);
      assert.ok(l.every(e=>['Prioritário','Complementar','Isolador'].includes(e.etapa)))}}
});
test('a semana da metodologia tem quatro sessões de 45 a 60 minutos',()=>{
  const f=m.fichaModelo(3,'etapas',3),com=m.DIAS.filter(d=>f.exercicios.some(e=>e.dia===d));
  assert.deepEqual(com,['Segunda','Quarta','Quinta','Sábado']);
  assert.deepEqual(m.DIAS.filter(d=>f.dias[d].corrida),['Terça','Sexta','Domingo']);
  for(const d of com){const t=m.minutos(f.exercicios.filter(e=>e.dia===d));assert.ok(t>=35&&t<=60,`${d}: ${t}`)}
  assert.equal(m.fichaModelo(4,'etapas',0).guia.some(g=>g.tema==='Corrida'),false);
});
test('RIR e descanso ficam nas faixas da metodologia',()=>{
  for(const x of Object.values(m.GRUPOS).flat())for(const n of x.t==='k'?[]:x.v){const e=m.exEtapa(n,''),r=e.intensidade.match(/\d/g).map(Number);
    assert.ok(Math.min(...r)>=1&&Math.max(...r)<=(x.t==='c'?3:2),n+' '+e.intensidade);
    if(x.t==='i')assert.ok(min(e.descanso)>=60&&min(e.reps)>=8,n)}
});
test('separar em etapas respeita a ordem e reconhece exercício desconhecido pelo descanso',()=>{
  const l=[{nome:'Elevação lateral com halteres',descanso:'60 s'},{nome:'Meu supino',descanso:'2 min'},{nome:'Outra remada',descanso:'90 s'},{nome:'Rosca X',descanso:'60 s'}];
  m.separaEtapas(l);assert.deepEqual(l.map(e=>e.etapa),['Isolador','Prioritário','Complementar','Isolador']);
const so=[{nome:'Rosca X',descanso:'60 s'}];m.separaEtapas(so);assert.equal(so[0].etapa,'Isolador');
  assert.equal(m.ordemEt({}),m.ORDEM.length);
});
test('mudar a ordem troca a posição e a etapa, e não mexe nos outros dias',()=>{
  const l=[['a','Segunda','Prioritário'],['z','Terça',''],['b','Segunda','Isolador'],['c','Segunda','Isolador'],['d','Segunda','']].map(([id,dia,etapa])=>({id,dia,etapa}));
  const ve=x=>x.filter(e=>e.dia==='Segunda').sort((a,b)=>m.ordemEt(a)-m.ordemEt(b)).map(e=>e.id+':'+e.etapa).join(' ');
  assert.equal(ve(m.moveEx(l,'c','Isolador','b')),'a:Prioritário c:Isolador b:Isolador d:');
  assert.equal(ve(m.moveEx(l,'a','Isolador',null)),'b:Isolador c:Isolador a:Isolador d:');
  assert.equal(ve(m.moveEx(l,'d','Prioritário','a')),'d:Prioritário a:Prioritário b:Isolador c:Isolador');
  assert.equal(m.moveEx(l,'b','Isolador','c'),null);assert.equal(m.moveEx(l,'c','Isolador',null),null);assert.equal(m.moveEx(l,'x','',null),null);
  assert.deepEqual(m.moveEx(l,'c','Isolador','b').find(e=>e.id==='z'),l[1]);assert.equal(l[0].etapa,'Prioritário');
  const sem=[{id:'1',dia:'Segunda'},{id:'2',dia:'Segunda'}],n=m.moveEx(sem,'2','','1');
  assert.deepEqual(n,[{id:'2',dia:'Segunda'},{id:'1',dia:'Segunda'}]);
});
test('isolador nunca é prioritário e a escolha entre compostos é respeitada',()=>{
  const et=l=>m.etapasDe(l.map(([nome,etapa='',descanso='60 s'])=>({nome,etapa,descanso})));
  /* tríceps + peito, com o tríceps marcado como prioritário e um exercício escrito à mão */
  assert.deepEqual(et([['Tríceps na corda','Prioritário'],['Supino inclinado com halteres','Complementar'],['Supino reto na máquina ou com barra','Complementar'],['Crossover na polia','Isolador'],['Tricipes Testa na Polia Unilateral','Isolador','90']]),
    ['Isolador','Prioritário','Complementar','Isolador','Isolador']);
  /* só isoladores */
  assert.deepEqual(et([['Rosca direta','Prioritário'],['Rosca martelo','Isolador'],['Encolhimento com halteres','Isolador']]),['Isolador','Isolador','Isolador']);
  /* dois prioritários depois de arrastar; e o segundo composto escolhido pela pessoa */
  assert.deepEqual(et([['Leg press','Prioritário'],['Agachamento','Prioritário']]),['Prioritário','Complementar']);
  assert.deepEqual(et([['Leg press','Complementar'],['Agachamento','Prioritário']]),['Complementar','Prioritário']);
  /* preparação é escolha da pessoa: fica, vem primeiro e não disputa o prioritário */
  assert.deepEqual(et([['Agachamento','Preparação'],['Levantamento terra romeno com halteres','Complementar'],['Mesa flexora','Isolador']]),['Preparação','Prioritário','Isolador']);
  assert.equal(m.ordemEt({etapa:'Preparação'}),0);
  assert.deepEqual(et([['Supino reto com barra',''],['Crossover na polia','Finalização']]),['Prioritário','Finalização']);
});
test('o tipo de exercícios escritos à mão sai do nome',()=>{
  const t=nome=>m.tipoDe({nome,descanso:''});
  for(const n of ['Supino fechado para tríceps','Remada curvada','Puxada na frente','Barra fixa','Stiff','Levantamento terra','Elevação pélvica','Mergulho nas paralelas','Flexão de braço'])assert.equal(t(n),'c',n);
  for(const n of ['Tríceps francês','Rosca concentrada','Bíceps na polia','Voador','Elevação frontal','Cadeira abdutora','Abdominal','Pullover na polia'])assert.equal(t(n),'i',n);
  assert.equal(t("Farmer's walk"),'k');assert.equal(m.exEtapa("Farmer's walk",'').reps,'');
  assert.equal(m.tipoDe({nome:'Exercício novo',descanso:'2 min'}),'c');
});
