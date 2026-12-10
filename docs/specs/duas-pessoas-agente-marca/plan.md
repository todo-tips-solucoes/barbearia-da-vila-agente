# Plano: duas pessoas ou mais no cadastro de quem escreve

## Arquivos

- `workflows/shared/graces.js`: `BVG_MOTIVOS.duas_pessoas`; prova em duas camadas (`BVG_DUAS_ESTENDIDA`, `BVG_PARENTE_ESTENDIDO`,
  `bvgCitaDuasPessoas`); barreira da D2 e recusa `marque_por_este_numero` no ramo `transferir_atendimento`.
- `workflows/shared/agente.js`: regras "Duas pessoas ou mais" e "Outra pessoa".
- `workflows/sub/entregar-rajada.json`: descrição do motivo na ferramenta `transferir_atendimento` (só texto).
- `tests/graces.test.js`, `tests/agente.test.js`, `tests/test_suite_validacao.py`, `tests/roteiros/r61.json` e `r63.json` a `r66.json`.
- Docs: `docs/melhorias-atendimento.md`, `docs/roteiros-atendimento.md`, contrato `ferramentas-graces.md`.

## Decisões de desenho

- **Duas camadas.** `BVG_OUTRA_PESSOA` e `BVG_NAO_E_OS_DOIS` não mudam (teste de equivalência com cópia das regexes antigas e 3000
  frases de semente fixa). A estendida só alimenta a prova de duas pessoas.
- **A prova nunca transfere.** Antes ela era o sinal que dispensava a oferta da equipe; agora só decide a barreira da D2 e a
  orientação. Quem transfere é o sinal do fluxo, como em todos os motivos. Reuso: `bvgEncaminhar`, `bvSinaisTurno`, `bvgRecusa`.
- **Sequência com dois serviços de pessoas diferentes.** O caminho `id_opcoes_servicos` não distingue pessoa e aceita o mesmo serviço
  duas vezes (dois filhos, "juvenil"): conferido em teste do plano da busca.
- **Registro.** A falha grava só códigos (`transferir_sem_sinal|duas_pessoas`, código `marque_por_este_numero`); a razão
  `encaminhar_equipe|duas_pessoas` contra `transferir_sem_sinal|duas_pessoas` continua sendo a medida diária.

## Limite do TESTE

No TESTE toda escrita vai ao barbeiro de teste, o único. Os roteiros usam "qualquer barbeiro" sem hora: a sequência cai no mesmo
barbeiro e não se sobrepõe. O caminho "barbeiros diferentes, um de cada vez" não é medível lá: o segundo horário no mesmo barbeiro
pode dar `horario_indisponivel` ou `ja_marcado`, e essa reprovação é do ambiente.

## Rollback

Republicar `bv-graces` e `entregar-rajada` da `develop` anterior. Sem migração; sem chave nova de config.
