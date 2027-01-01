# muscle-tracker

Código do **ERGUE**, app de treino. Slogan: *Sua evolução em movimento*. O nome e o slogan ficam em `MARCA` e `SLOGAN` (index.html), no `title`, no `apple-mobile-web-app-title` e no manifest. Os títulos usam a fonte Archivo (licença OFL), recortada em `titulos.woff2`.

## Contas, alunos e treinadores

- Qualquer pessoa entra com a conta Google, autoriza o uso dos dados e cria a ficha (modelo geral, em branco ou à espera do treinador).
- Aluno e treinador se vinculam por um link de convite, criado por qualquer um dos dois, que vale 7 dias e uma vez. O treinador vê a ficha e os registros do aluno e muda só a ficha. Os dois podem desfazer o vínculo.
- O treino pode ser montado por etapas (preparação, prioritário, complementares, isoladores e finalização opcional), por dia ou pela semana de exemplo. O app se apresenta como educativo e indica o acompanhamento de um personal com CREF. Testes: `node --test scripts/etapas.test.mjs`
- A ordem dos exercícios muda arrastando a alça à esquerda do nome, ou com as setas do teclado. Soltar em outra etapa muda a etapa do exercício.
- O catálogo (`CATALOGO`, em index.html) reúne os exercícios por grupo muscular e propósito. É dele que saem a busca, o mapa do corpo e as sugestões de Trocar hoje. A lista, os textos e o desenho são próprios. Para incluir um exercício, acrescente o nome na linha do propósito. Testes: `node --test scripts/catalogo.test.mjs`
- Quem garante o acesso é [firestore.rules](firestore.rules), não a tela. Testes: `cd testes-regras && npm ci && npm test` (precisa de Java 11 ou mais novo).
- Enquanto as regras novas não estão publicadas, o app funciona como antes, só para a conta já autorizada.

## Publicar

O workflow [Publicar](.github/workflows/publicar.yml) testa as regras e as publica, e depois envia o app ao Firebase Hosting. Roda a cada mudança no app ou nas regras que chega ao `main`, ou à mão em Actions. Usa o segredo `FIREBASE_SERVICE_ACCOUNT`. As versões anteriores das regras ficam no Firebase, em Firestore, Regras, Histórico.

O workflow [Relatório do piloto](.github/workflows/piloto.yml) roda à mão e mostra só totais: contas criadas, quantas fizeram a ficha, quantas registraram treino e quantas ainda registravam na 4ª semana.

## Aviso de semana leve

- Um exercício está em queda quando o resultado cai em duas sessões seguidas, comparando carga e repetições série a série. Subir a carga, fazer menos séries ou parar mais longe da falha (RIR maior) não conta como queda.
- Um exercício em queda: o cartão dele pede menos séries, por até 14 dias.
- Dois ou mais em queda dentro de 7 dias: a aba Semana abre uma semana leve, que vale por mais 7 dias e suspende os avisos de aumento de carga.

Testes: `node --test scripts/semana-leve.test.mjs`

## Análise da semana

O cartão no alto da aba Semana cruza sono, peso, cargas e cardio e diz o que fazer, com no máximo três recomendações. Usa só os dados que a pessoa tem, não grava nada e não aparece para o treinador.

| Sinal | Quando aparece |
| --- | --- |
| Noite ruim | Menos de 5 h, menos de 6 h e 30 min abaixo do normal, ou nota abaixo de 60 e 8 pontos abaixo do normal. Com treino de força previsto, segura a carga no dia; só com corrida, pede corrida leve. |
| Sono da semana | Com 4 noites ou mais em 7 dias: média abaixo de 6h30, 45 min abaixo do normal ou nota 8 pontos abaixo. O normal são os 28 dias anteriores, com 10 noites ou mais. |
| Sono da semana e exercício em queda | Segura todas as cargas. |
| Peso | Queda de mais de 1% por semana, com 3 medidas ou mais em 28 dias e 10 dias entre a primeira e a última. |
| Corrida longa | Mais de 10% e 1 km acima da maior dos 30 dias anteriores ([estudo com 5.200 corredores](https://pmc.ncbi.nlm.nih.gov/articles/PMC12421110)). |
| Volume de cardio | 50% e 45 min acima do normal, só se o sono ou o desempenho também pioraram. |

A semana leve vem sempre antes e nada a contradiz. Quando a análise segura a carga, o cartão do exercício e o formulário trocam "Aumente a carga" por "Segure a carga". Testes: `node --test scripts/analise.test.mjs`

## Aba Registro

A aba Registro abre com o dia de hoje: os exercícios da ficha, com o que já foi anotado e o que falta, e depois cardio, peso e medidas. Abaixo ficam os dias anteriores, e tocar numa linha abre a correção. O treinador que abre a ficha de um aluno vê só o histórico.

## Metas de treino

O quadro no alto de Evolução, Treinos, mostra quantos treinos a pessoa fez e quantos quer fazer na semana (segunda a domingo), no mês e no ano, separados em musculação e cardio. Cada meta é opcional. Musculação conta uma vez por dia, com registro manual, do Garmin ou os dois. Cardio conta cada registro, de qualquer tipo, mesmo dois no mesmo dia; só ioga, pilates, respiração, meditação e mobilidade ficam de fora. As metas ficam em `usuarios/{uid}`, no campo `metas`, que o treinador não vê. Testes: `node --test scripts/metas.test.mjs`

## Peso e medidas

Peso, % de gordura e taxa basal (Peso) e as medidas com fita, em cm, de cintura, peito, braço, coxa e quadril (Medidas) são registrados em Registro ou em Evolução, Corpo. Cada dia guarda um registro, com os dois grupos juntos, e basta preencher um campo. Ficam em `usuarios/{uid}/medidas`, que só a própria pessoa lê: o treinador vinculado não vê. Testes: `node --test scripts/medidas.test.mjs`

## Sincronização com o Garmin

O workflow [Sincronizar Garmin](.github/workflows/garmin.yml) roda a cada 3 horas e copia todas as atividades e o sono do Garmin Connect para o app. Na primeira vez, traz os últimos 12 meses.

Da sessão de força vêm título, duração e frequência cardíaca. As cargas continuam anotadas no app. Um dia com carga anotada e sessão do Garmin conta como um treino só. Caminhada, bicicleta, natação e qualquer outro tipo aparecem no Registro e na Evolução com o nome do tipo, e não entram nos números de corrida.

O sono aparece em Evolução, Sono: tempo, horário, fases e nota de cada noite, no dia em que a pessoa acordou. Fica em `usuarios/{uid}/sono`, que só a própria pessoa lê e só a sincronização grava. As noites dos últimos 14 dias são relidas, porque o Garmin pode corrigi-las.

Segredos do repositório, em Settings, Secrets and variables, Actions:

| Segredo | O que é |
| --- | --- |
| `GARMIN_API_KEY` | Chave criada em [Garmin Connect, Personal API Key](https://connect.garmin.com/app/settings/personalApiToken). Ela vence no prazo escolhido na criação; quando vencer, crie outra e atualize o segredo. |
| `FIREBASE_SERVICE_ACCOUNT` | Conteúdo inteiro do arquivo JSON gerado no Firebase, em Configurações do projeto, Contas de serviço, Gerar nova chave privada. |
| `FIREBASE_UID` | Opcional. Com mais de uma conta no app, a sincronização usa a que já sincronizava; preencha só para escolher outra. |

- Para rodar na hora, ou buscar desde outra data: Actions, Sincronizar Garmin, Run workflow.
- Pelo app: Registro, Sincronizar Garmin. Na primeira vez em cada aparelho, o app pede um token do GitHub restrito a este repositório, só com a permissão Actions (leitura e escrita). Ele fica no aparelho, não no código. Se perder o aparelho, apague o token em [Personal access tokens](https://github.com/settings/personal-access-tokens).
- Uma atividade apagada no app não volta, e as editadas não são sobrescritas.
- Um cardio digitado à mão impede a cópia do equivalente do Garmin: mesmo tipo e dia, com distância até 10% diferente ou, sem distância em um dos dois, tempo até 20% diferente. Se o do Garmin chegou antes, o app avisa ao salvar o digitado, e a pessoa decide. A regra está nos dois arquivos, e `node --test scripts/cardio-repetido.test.mjs` confere se continuam iguais.
- O GitHub desativa workflows agendados de repositórios públicos depois de 60 dias sem atividade no repositório. Se isso acontecer, reative em Actions.

Testes: `node --test scripts/garmin-sync.test.mjs`
