# Médios da revisão de 08/12 (P2)

Duas correções em `workflows/shared/`, sem nó, ligação nem migração.

- **Serviço consultado zera na escrita.** `pedido.servico_consultado` entra na constante única `BVG_PEDIDO_FEITO` (`graces.js`), espalhada na escrita simples (`limpaCom`) e na do conjunto. O que difere fica local (`faltantes: null` só no conjunto). A constante é exportada e fácil de estender (o P6 acrescenta uma marca).
- **Nono dígito só com o 55.** `bvMCom9` (regra do 9) separado de `bvMCelular`, que só a aplica quando o 55 saiu. A comparação de homônimo usa `bvMCom9(bvMSemDdi(c.celular))`.
- **D11.** `cadastrar_cliente` com telefone sem o 55 encaminha para a equipe (`ddi_fora_do_brasil`), depois do ramo `cfg.redirecionar`.

Fora: `@lid` (espera a contagem da D11), qualquer chamada nova à Graces, ao Chat Master ou ao modelo.
