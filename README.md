# muscle-tracker

## Aviso de semana leve

- Um exercício está em queda quando o resultado cai em duas sessões seguidas, comparando carga e repetições série a série. Subir a carga, fazer menos séries ou parar mais longe da falha (RIR maior) não conta como queda.
- Um exercício em queda: o cartão dele pede menos séries, por até 14 dias.
- Dois ou mais em queda dentro de 7 dias: a aba Semana abre uma semana leve, que vale por mais 7 dias e suspende os avisos de aumento de carga.

Testes: `node --test scripts/semana-leve.test.mjs`

## Sincronização com o Garmin

O workflow [Sincronizar Garmin](.github/workflows/garmin.yml) roda a cada 3 horas e copia todas as atividades do Garmin Connect para o app. Na primeira vez, traz os últimos 12 meses.

Da sessão de força vêm título, duração e frequência cardíaca. As cargas continuam anotadas no app. Um dia com carga anotada e sessão do Garmin conta como um treino só. Caminhada, bicicleta, natação e qualquer outro tipo aparecem no Registro com o nome do tipo, e não entram nos números de corrida nem nos gráficos.

Segredos do repositório, em Settings, Secrets and variables, Actions:

| Segredo | O que é |
| --- | --- |
| `GARMIN_API_KEY` | Chave criada em [Garmin Connect, Personal API Key](https://connect.garmin.com/app/settings/personalApiToken). Ela vence no prazo escolhido na criação; quando vencer, crie outra e atualize o segredo. |
| `FIREBASE_SERVICE_ACCOUNT` | Conteúdo inteiro do arquivo JSON gerado no Firebase, em Configurações do projeto, Contas de serviço, Gerar nova chave privada. |
| `FIREBASE_UID` | Só é preciso se mais de uma conta usar o app. |

- Para rodar na hora, ou buscar desde outra data: Actions, Sincronizar Garmin, Run workflow.
- Pelo app: Registro, Sincronizar Garmin. Na primeira vez em cada aparelho, o app pede um token do GitHub restrito a este repositório, só com a permissão Actions (leitura e escrita). Ele fica no aparelho, não no código. Se perder o aparelho, apague o token em [Personal access tokens](https://github.com/settings/personal-access-tokens).
- Uma atividade apagada no app não volta, e as editadas não são sobrescritas.
- Uma corrida digitada à mão no mesmo dia, com distância até 10% diferente, impede a cópia da equivalente do Garmin.
- O GitHub desativa workflows agendados de repositórios públicos depois de 60 dias sem atividade no repositório. Se isso acontecer, reative em Actions.

Testes: `node --test scripts/garmin-sync.test.mjs`
