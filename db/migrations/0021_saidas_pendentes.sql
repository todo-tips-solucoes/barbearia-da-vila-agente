-- 0021 saidas pendentes (P10, reenvio conferido da resposta que falhou; owner, 2026-12-08, D14). Identico em PROD e TESTE; idempotente.
-- Cada linha e uma mensagem do agente que o `Enviar N` do entregar-rajada nao conseguiu entregar (a falha e a primeira e as posicoes
-- seguintes do turno, que nem foram tentadas). O bv-mensagens confere no Chat Master (GET das mensagens do chamado) antes de reenviar:
-- o Chat Master nao tem chave contra mensagem duplicada. `desde` = inicio do turno (limite inferior da conferencia).
-- Contem o texto da resposta e o telefone (envio.body.number): linha encerrada sai do banco apos reenvio.retencao_dias (mesmo com a chave desligada).
CREATE TABLE IF NOT EXISTS saidas_pendentes (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  contato_id bigint NOT NULL REFERENCES contatos(id) ON DELETE CASCADE,
  turno_id uuid NOT NULL,
  posicao smallint NOT NULL CHECK (posicao BETWEEN 1 AND 4),
  tipo text NOT NULL CHECK (tipo IN ('texto','lista')),
  texto text NOT NULL,
  lista jsonb,
  envio jsonb NOT NULL,
  desde timestamptz NOT NULL,
  validade_em timestamptz NOT NULL,
  situacao text NOT NULL DEFAULT 'pendente' CHECK (situacao IN ('pendente','reenviada','ja_entregue','vencida','descartada')),
  tentativas smallint NOT NULL DEFAULT 0,
  reservada_em timestamptz,
  criada_em timestamptz NOT NULL DEFAULT now(),
  encerrada_em timestamptz,
  UNIQUE (turno_id, posicao),
  CHECK ((situacao = 'pendente') = (encerrada_em IS NULL))
);
CREATE INDEX IF NOT EXISTS saidas_pendentes_situacao_idx ON saidas_pendentes (situacao, validade_em);
CREATE INDEX IF NOT EXISTS saidas_pendentes_contato_idx ON saidas_pendentes (contato_id);
-- M12 (10/12): a guarda da equipe (handoff iniciado depois da proposta) consulta handoffs por contato e inicio; antes so havia o indice parcial do aberto.
CREATE INDEX IF NOT EXISTS handoffs_contato_inicio_idx ON handoffs (contato_id, iniciado_em);
