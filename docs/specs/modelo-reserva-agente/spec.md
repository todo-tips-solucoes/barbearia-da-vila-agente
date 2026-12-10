# Modelo de reserva nativo no nó Agente

Decisão do owner em 10/12 (depois do parecer de três especialistas): rede de segurança contra a recusa ou a chamada presa, intermitentes, do modelo na OpenAI ("Request blocked.", "flagged"; 3862 em PROD, R45). A causa é atacada em outro PR (esquema da ferramenta `horarios_livres`); este PR só protege o turno enquanto ela existir.

## O quê

1. Nó novo `Modelo reserva` (`lmChatOpenAi` 1.3, mesmas opções e mesma credencial do `Modelo`; só o `model` muda: `agente.modelo_reserva`, `gpt-5.6-terra`) ligado ao `Agente` em `ai_languageModel` índice 1, com `needsFallback: true` no `Agente`. Funciona por `withFallbacks` do LangChain (n8n 2.43.5): por chamada ao modelo, no mesmo passo, com os resultados das ferramentas preservados; dispara com qualquer erro do principal; se os dois falham, sobe o erro do principal e o turno cai na contingência como hoje.
2. `agente.modelo_retentativas` 1 para 0 e `Agente.maxTries` 3 para 2: o `maxRetries` do SDK não repete na prática e a retentativa do nó recomeça o laço do zero (reexecuta ferramentas). Pior caso de um passo: 2 tentativas x 2 modelos x 15 s + 1 s = 61 s (antes ~92 s), dentro do `execucao.turno_timeout_s` (140 s).
3. Observabilidade sem migração: o `Concluir turno` grava `('agente', 'agente|modelo_reserva', 'respondeu' | 'contingencia')` em `falhas_agente` quando o `Modelo reserva` executou. Não é falha: os smokes e o alerta `agente_falhou` não o contam.
4. Alerta de degradação silenciosa: `bv-alerta` conta esse registro na janela `alerta.repetir_min` e avisa com `alerta.modelo_reserva_limiar` (5) ou mais, no máximo um aviso por hora.

## Fora do escopo

Trocar o modelo principal, tratar a causa da recusa, nó ou ligação `main` nova, ciclo, migração.
