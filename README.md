# muscle-tracker

## Sincronização com o Garmin

O workflow [Sincronizar Garmin](.github/workflows/garmin.yml) roda a cada 3 horas e copia as corridas do Garmin Connect para o app. Na primeira vez, traz os últimos 12 meses. Outras atividades ainda não entram.

Segredos do repositório, em Settings, Secrets and variables, Actions:

| Segredo | O que é |
| --- | --- |
| `GARMIN_API_KEY` | Chave criada em [Garmin Connect, Personal API Key](https://connect.garmin.com/app/settings/personalApiToken). Ela vence no prazo escolhido na criação; quando vencer, crie outra e atualize o segredo. |
| `FIREBASE_SERVICE_ACCOUNT` | Conteúdo inteiro do arquivo JSON gerado no Firebase, em Configurações do projeto, Contas de serviço, Gerar nova chave privada. |
| `FIREBASE_UID` | Só é preciso se mais de uma conta usar o app. |

- Para rodar na hora, ou buscar desde outra data: Actions, Sincronizar Garmin, Run workflow.
- Uma corrida apagada no app não volta, e as editadas não são sobrescritas.
- Uma corrida digitada à mão no mesmo dia, com distância até 10% diferente, impede a cópia da equivalente do Garmin.
- O GitHub desativa workflows agendados de repositórios públicos depois de 60 dias sem atividade no repositório. Se isso acontecer, reative em Actions.

Testes: `node --test scripts/garmin-sync.test.mjs`
