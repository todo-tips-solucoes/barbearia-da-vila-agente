# O sim a uma proposta vencida renova o resumo

Frente P8c do plano de correções pós-deploy de 08/12 (D4 do owner: sim). Trilha completa, sobre o P8a (`bvgFalaConfirma`) e o P8b (validade e guarda da equipe).

## O quê

1. Proposta pendente, vencida por tempo, da mesma ferramenta, com uma fala que a executaria (`bvgFalaConfirma` por `bvgChaveConfirma`): a ferramenta cria a proposta nova (`proposta_nova`, o efeito da fase 1) e devolve o resumo para confirmar de novo. Nada é escrito na agenda. No cancelar, sai pelo `bvgCancDireto`.
2. Guardas: (a) as barreiras da escrita valem antes (`bvgBarreirasProposta`: `cancelar_dito`, equipe, Jayme, segunda vez, barbeiro de teste); a recusa sai no lugar do resumo; (b) data e hora passadas não renovam; (c) cancelar da lista "Remarcar / Cancelar mesmo" com sim genérico cai em `cliente_nao_disse_cancelar`; (d) registra `graces|proposta_renovada`.
3. Proposta anterior a uma transferência ou a uma fala da equipe nunca renova: a `info` do `Contexto` ganha `sem_equipe` (mesmo critério da guarda do P8b) e `dados`.

## Fora do escopo

Executar a proposta vencida com o sim (nunca). Renovar sem a fala que confirma. Nó, ligação, ciclo ou migração novos.
