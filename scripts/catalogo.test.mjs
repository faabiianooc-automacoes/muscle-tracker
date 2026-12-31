/* Testa o catálogo e as sugestões de troca direto do index.html. Rodar: node --test scripts/catalogo.test.mjs */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const pega=(de,ate)=>{const i=html.indexOf(de),j=html.indexOf(ate,i);assert.ok(i>=0&&j>i,'trecho não encontrado: '+de);return html.slice(i,j)};
const linhaDe=n=>html.slice(html.search(new RegExp(`^const ${n} ?=`,'m'))).split('\n')[0];
const m=new Function(`${linhaDe('PADRAO')}
${linhaDe('juntaNomes')}
${pega('const CATALOGO=','const NUM_C=')}
${pega('const GRUPOS=','/* ---------- catálogo')}
${pega('const BRACO=','const EXTRA=')}
${pega('const CORPO_A=','const GUIA_GERAL')}
return {PADRAO,CATALOGO,GRUPOS,DIVISOES,GRUPOS_CAT,propositoDe,propRegra,catalogoCom,secoesDe,semNota,MAPA:[...FRENTE,...COSTAS]}`)();
const nomes=m.CATALOGO.flatMap(p=>p.v),acha=(o,cat=m.catalogoCom([]))=>m.secoesDe(cat,o);

test('o catálogo não repete nomes e tudo que ele cita existe',()=>{
  assert.equal(new Set(nomes.map(n=>n.toLowerCase())).size,nomes.length);
  assert.equal(new Set(m.CATALOGO.map(p=>p.nome)).size,m.CATALOGO.length);
  for(const p of m.CATALOGO){assert.ok('cik'.includes(p.t));assert.ok(p.v.length>=3,p.nome);for(const g of p.junto)assert.ok(m.GRUPOS_CAT.includes(g)&&g!==p.grupo,p.nome+' '+g)}
});
test('as regras de nome levam cada exercício do catálogo ao próprio propósito',()=>{
  for(const p of m.CATALOGO)for(const n of p.v)assert.equal(m.propRegra(n)?.nome,p.nome,n);
});
test('o tipo do catálogo combina com o da metodologia, e todo exercício dela é reconhecido',()=>{
  const usados=[...Object.values(m.GRUPOS).flat().flatMap(x=>x.v.map(n=>[x.t,n])),...Object.values(m.DIVISOES).flat().flatMap(([,[,...l]])=>l)];
  for(const [t,n] of usados)assert.equal(m.propositoDe(n)?.t,t,n);
  for(const e of m.PADRAO.exercicios)assert.ok(m.propositoDe(e.nome),e.nome);
});
test('nomes escritos à mão caem no propósito certo',()=>{
  for(const [n,p] of [['Tricipes Testa na Polia Unilateral','Tríceps testa e francês'],['SUPINO INCLINADO','Supino inclinado'],['Voador','Crucifixo'],['Voador inverso','Deltoide posterior'],['Puxada na frente','Puxada vertical'],['Remada curvada','Remada'],['Bíceps na polia','Rosca'],['Hip thrust','Elevação pélvica'],['Gêmeos sentado','Elevação dos calcanhares'],['Hack','Agachamento e leg press']])assert.equal(m.propositoDe(n)?.nome,p,n);
  assert.equal(m.propositoDe('Exercício X'),null);
});
test('a troca sugere primeiro o mesmo propósito, com o que a pessoa já fez no topo',()=>{
  const cat=m.catalogoCom(['Meu supino inclinado','Supino inclinado na máquina','Exercício X'],n=>n==='Supino inclinado na máquina'?'2026-12-01':'');
  const l=acha({grupo:'=',ref:'Supino inclinado com halteres',fora:n=>n==='Supino inclinado com halteres'},cat);
  assert.match(l[0].titulo,/^Mesmo propósito/);assert.equal(l[0].itens[0].n,'Supino inclinado na máquina');
  assert.ok(l[0].itens.some(x=>x.n==='Meu supino inclinado'));assert.ok(!l[0].itens.some(x=>x.n==='Supino inclinado com halteres'));
  assert.ok(l.slice(1).every(s=>s.titulo.startsWith('Também de peito'))&&!l.some(s=>/crucifixo/.test(s.titulo)));
  for(const n of nomes)assert.ok(acha({grupo:'=',ref:n,fora:x=>x===n})[0].itens.length>=2,n);
  assert.equal(m.semNota('Puxada alta (pegada confortável)'),m.semNota('Puxada alta'));
});
test('a busca ignora acentos, acha outros nomes e respeita o grupo',()=>{
  const n=o=>acha(o).flatMap(s=>s.itens.map(x=>x.n));
  assert.deepEqual(n({busca:'peck deck'}),['Crucifixo na máquina','Crucifixo inverso na máquina']);
  assert.ok(n({busca:'triceps corda'}).includes('Tríceps na corda'));assert.ok(n({busca:'glúteos polia'}).includes('Coice de glúteo na polia'));
  const g=acha({grupo:'Glúteos'});assert.equal(g[0].titulo,'Elevação pélvica');assert.ok(g.some(s=>/foco é quadríceps/.test(s.nota)));
  assert.equal(n({grupo:'Bíceps',busca:'supino'}).length,0);
  assert.equal(n({}).length,nomes.length);assert.ok(acha({grupo:'=',ref:'Leg press',busca:'remada'}).length>0);
  assert.equal(acha({},m.catalogoCom(['Exercício X'])).at(-1).itens[0].n,'Exercício X');
});
test('todo músculo do mapa está no catálogo, e só corpo inteiro fica fora do mapa',()=>{
  const g=new Set(m.MAPA.map(x=>x[0]));for(const x of g)assert.ok(m.GRUPOS_CAT.includes(x),x);
  assert.deepEqual(m.GRUPOS_CAT.filter(x=>!g.has(x)),['Corpo inteiro']);
});
