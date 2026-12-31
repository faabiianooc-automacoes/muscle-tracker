/* Testa peso e medidas direto do index.html. Rodar: node --test scripts/medidas.test.mjs */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const pega=(de,ate)=>{const i=html.indexOf(de),j=html.indexOf(ate,i);assert.ok(i>=0&&j>i,'trecho não encontrado: '+de);return html.slice(i,j)};
const {leMedida,poeMedida,resumoM}=new Function(`${pega('const numero=','\nconst somaReps')}
${pega('const MEDIDAS=','\nfunction editaMedida')}
return {leMedida,poeMedida,resumoM}`)();

test('lê o número como a pessoa escreve',()=>{
  assert.equal(leMedida('peso','82,4 kg'),82.4);
  assert.equal(leMedida('gordura','18.5%'),18.5);
  assert.equal(leMedida('basal','1.850'),1850);
  assert.equal(leMedida('basal','1850 kcal'),1850);
  assert.equal(leMedida('peso',' '),null);
  for(const [k,t] of [['peso','824'],['peso','abc'],['gordura','1'],['basal','18']])assert.ok(Number.isNaN(leMedida(k,t)),k+' '+t);
});
test('segunda medida do dia completa a primeira',()=>{
  const l=poeMedida([],null,'2026-12-30',{peso:82,gordura:null,basal:null},'jejum');
  assert.deepEqual(l,[{id:'2026-12-30',data:'2026-12-30',tipo:'medida',peso:82,obs:'jejum'}]);
  assert.deepEqual(poeMedida(l,null,'2026-12-30',{peso:null,gordura:18,basal:1800},''),[{id:'2026-12-30',data:'2026-12-30',tipo:'medida',peso:82,gordura:18,basal:1800,obs:'jejum'}]);
});
test('editar apaga o campo em branco e mudar a data não duplica',()=>{
  const c={id:'2026-12-30',data:'2026-12-30',tipo:'medida',peso:82,gordura:18,obs:''};
  assert.deepEqual(poeMedida([c],c,'2026-12-29',{peso:82,gordura:null,basal:null},''),[{id:'2026-12-29',data:'2026-12-29',tipo:'medida',peso:82,obs:''}]);
});
test('resumo mostra só o que foi medido',()=>{
  assert.equal(resumoM({peso:82.4,basal:1850}),'82,4 kg, taxa basal 1.850 kcal');
});
test('peso e medidas com fita dividem o dia sem um apagar o outro',()=>{
  const so={cintura:84,peito:null,braco:36,coxa:null,quadril:null},c={id:'2026-12-30',data:'2026-12-30',tipo:'medida',peso:82,obs:''};
  const [dois]=poeMedida([c],null,'2026-12-30',so,'');
  assert.deepEqual(dois,{...c,cintura:84,braco:36});
  assert.deepEqual(poeMedida([dois],dois,'2026-12-30',{...so,braco:null},''),[{...c,cintura:84}]);
  /* mudar a data das medidas deixa o peso no dia dele */
  assert.deepEqual(poeMedida([dois],dois,'2026-12-20',so,''),[c,{id:'2026-12-20',data:'2026-12-20',tipo:'medida',cintura:84,braco:36,obs:''}]);
  assert.equal(leMedida('cintura','84,5 cm'),84.5);
});
