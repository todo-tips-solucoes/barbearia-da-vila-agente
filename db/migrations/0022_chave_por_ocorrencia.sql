-- 0022 chave por ocorrencia (M17, owner 10/12/2026): a serie recorrente marcada no balcao tem varias ocorrencias com o mesmo
-- idAgenda; a chave (idAgenda, tipo) so deixava uma pendente. Passa a ser (idAgenda, tipo, inicio). NULLS NOT DISTINCT: `inicio` e
-- anulavel e duas pendentes sem inicio continuam colidindo. Cria primeiro e derruba depois: a chave nova contem a antiga, entao a
-- criacao nao falha nas linhas existentes. Sem UPDATE nem DELETE de dados; idempotente.
-- Nao reaplique a 0010 a mao depois desta (recriaria o indice antigo). O codigo anterior exige o indice antigo: aplicar e publicar
-- na mesma sessao (volta atras em docs/specs/conciliacao-serie-e-telefone/plan.md).
CREATE UNIQUE INDEX IF NOT EXISTS mensagens_agendadas_pendente_ocorrencia_idx ON mensagens_agendadas (graces_agendamento_id, tipo, inicio) NULLS NOT DISTINCT WHERE situacao = 'pendente';
DROP INDEX IF EXISTS mensagens_agendadas_pendente_unico_idx;
