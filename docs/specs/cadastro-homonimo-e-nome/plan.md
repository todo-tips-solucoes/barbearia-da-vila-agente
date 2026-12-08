# Plano: homônimos e nome do contato

## Como

1. `shared/graces.js`
   - `identificar_cliente`: `bvgHomonimos` antes do caminho de um cadastro; estágio `homonimo` com `bvgReqsCliente` de até 3
     cadastros; `bvgEscolherHomonimo` (futuro visível por `bvgAgsVisiveis`, senão maior `dataAbertura`, senão o primeiro); o
     escolhido segue por `bvgPassoUltimo` com as 2 respostas dele. `bvgComHomonimo` põe a falha `cliente|homonimo` no resultado
     final, sem esconder outra falha.
   - `meus_agendamentos` (etapa `ident`): repassa o estágio dos homônimos e continua com os agendamentos do escolhido, já lidos.
   - `bvgRotulosUnicos` nos títulos da lista de nomes diferentes (chave do toque: `bvNomeBarb` do título cortado).
   - `bvgPedCliente` põe `contato_nome` no pedido; `bvgCadastrado` também, só no POST aceito.
   - `bvgContatoNome`, no fim do `bvGPasso` (um ponto só): com a chave já no pedido da sessão, retira; igual ao da sessão anterior,
     só grava; senão emite o efeito `contato_nome`.
2. `shared/mensagens.js`: `bvMContatoNome(nome, canalId, permitidos)` monta `{path, body:{id, name}}` ou `null` (id inválido, sem
   nome, fora da trava).
3. `shared/config.js` + `config/ambientes/*.json`: `BV_CONTATO_NOME_TESTE` = `teste.contato_nome_ids` no TESTE, `null` em PROD.
4. `bv-graces.json`
   - `Contexto`: coluna `contato_canal_id` (`contatos.chatmaster_contato_id`).
   - `Efeitos`: campo `contato`.
   - Ramo linear: `Persistir` → `Nome do contato?` → (sim) `Atualizar contato` (HTTP, credencial do Chat Master, timeout,
     `neverError`, sem retry) → `Registrar nome` (falha: `pedido.contato_nome = ''` e `falhas_agente`) → `Handoff?`; (não) →
     `Handoff?`.
5. Suíte: `r58.json` e, em `suite-validacao.py`, o contato simulado (`contato_cm`, nome neutro antes) no `contactId` dos eventos
   do R58 e a determinística `nome_cm_da_graces` (K4) no fim.

## Deploy

Só o `bv-graces` (o `Contexto` e o ramo novo são dele; o `entregar-rajada` não muda). Para voltar, publicar o anterior.

## Riscos

- O id do contato vem do estado (`contatos.chatmaster_contato_id`), gravado pela recepção. No TESTE, a trava impede tocar o
  contato real dos eventos simulados; em PROD, cada contato tem o seu id.
- Equipe que renomeou o contato à mão: o nome volta ao da Graces na próxima sessão em que o nome da Graces mudar (só quando difere
  do gravado na sessão anterior), não a cada sessão.
