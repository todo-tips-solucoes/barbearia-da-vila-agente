# Spec: referencia-inicios-livres

Decisao (d) do owner, 10/12. A referencia da avaliadora da suite (`referencia_graces`) listava so a grade de
`GET /agenda/horarios-livres`; o agente oferece tambem os inicios que `bvgLivre` soma (fins das ocupacoes de
`GET /agenda/horarios` que cabem inteiros). Em 10/12, 8 roteiros reprovaram em K4 por "13:10 Pedro Henrique"
(atendimento 12:40-13:10, proximo as 14:00; grade 10:00, 13:20, 16:00, 18:40).

## Requisitos
- FR-1: a referencia lista os mesmos inicios do agente, sem segunda copia da regra (deduplicacao).
- FR-2: so leitura na Graces; sem ocupacoes validas vale so a grade, como no agente.
- FR-3: teste unitario sem rede com o caso do 13:10.
