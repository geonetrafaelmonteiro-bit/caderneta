# Monteiro Finanças — controle financeiro pessoal

App web instalável (PWA), sem dependências e sem etapa de build, inspirado nos recursos de apps como o Mobills. O app antigo, na pasta acima, não foi alterado.

## Rodar no computador

```
node servidor.js
```

Abra http://localhost:5180. Testes das regras de negócio: `node --test testes/*.test.js`.

## Publicar (para instalar no celular)

Envie o conteúdo desta pasta a uma hospedagem estática com HTTPS (Netlify, Cloudflare Pages, GitHub Pages). `testes/`, `servidor.js` e `.claude/` não são necessários no site. Depois de alterar arquivos, aumente a versão `CACHE` em `sw.js`.

## O que tem

- Visão geral: saldo, saldo previsto, receitas e despesas do mês, contas a pagar, cartões e planejamento. Tudo segue o mês escolhido: meses passados mostram o que foi realizado; meses futuros, o previsto.
- Lançamentos: despesa, receita, cartão e transferência; pago/pendente; fixos (semanal, mensal, anual) e parcelados; tags, observação, ignorar; duplicar; busca, filtros, calendário e edição em lote.
- Contas: várias contas, arquivar, ajuste de saldo.
- Cartões: limite, fechamento e vencimento, faturas, pagamento total ou parcial, reabertura, estorno, antecipação de parcelas.
- Planejamento: limite de gasto por categoria e mês, com alertas.
- Objetivos: aportes, retiradas e valor mensal necessário.
- Relatórios: por categoria, subcategoria, conta/cartão e tag; receitas x despesas; evolução do saldo.
- Categorias e subcategorias, tags.
- Lançar despesa pela foto do comprovante (opcional, com IA; veja abaixo).
- Importação de planilha Excel (.xlsx), CSV e OFX, com prévia; exportação para Excel (.xlsx), PDF e CSV; backup e restauração.
- Tema claro/escuro, ocultar valores, uso offline.

## O que não tem (exigiria um servidor)

- Conexão automática com bancos (Open Finance).
- Login e sincronização entre aparelhos.
- Notificações com o app fechado (o aviso aparece ao abrir).
- Leitura de SMS ou notificações bancárias, assistente no WhatsApp, anexos (a foto é usada só para a leitura, não é guardada) e várias moedas (os dois últimos são possíveis sem servidor, mas ficaram de fora).

## Importar planilha

Uma linha de títulos com **Data** e **Valor** (ou colunas separadas **Entrada** e **Saída**); opcionais: **Descrição**, **Categoria** (nome igual ao do app) e **Tipo** (receita ou despesa). Se todos os valores forem positivos e não houver tipo, o app sugere que são despesas. Formato antigo `.xls` não é aceito.

## Lançar por foto

Usa a API do Claude (Anthropic), paga e separada da assinatura do Claude.ai. Cada pessoa cola a própria chave em **Ajustes**; ela fica no `localStorage` (chave `monteiro.ia`), fora dos backups, e **nunca deve ser colocada no código ou no repositório**. A cada leitura são enviados a foto reduzida e os nomes das categorias de despesa. O lançamento só é salvo depois que o usuário confere. Quem tiver acesso ao aparelho ou publicar outra página no mesmo endereço (`usuario.github.io`) consegue ler a chave, por isso defina um limite de gasto na conta.

## Importar fatura de cartão em PDF

Usa a mesma chave da leitura de foto. O **PDF inteiro** é enviado à Anthropic. O app lista compras, parcelas, tarifas e estornos (pagamentos e saldo anterior ficam de fora), sugere a categoria e mostra uma tela de conferência; o que já parece lançado vem desmarcado. Só as parcelas cobradas nesta fatura são lançadas, sem criar as futuras. PDF protegido por senha não é aceito (imprima como PDF para gerar uma cópia sem senha). Máximo de 10 MB.

## Onde ficam os dados

Somente no navegador do aparelho (`localStorage`, chave `caderneta.v2`), sem criptografia. Faça backups em **Ajustes**.
