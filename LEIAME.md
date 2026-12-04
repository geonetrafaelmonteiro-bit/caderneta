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

- Visão geral: saldo, saldo previsto, receitas e despesas do mês, contas a pagar, cartões e planejamento.
- Lançamentos: despesa, receita, cartão e transferência; pago/pendente; fixos (semanal, mensal, anual) e parcelados; tags, observação, ignorar; duplicar; busca, filtros, calendário e edição em lote.
- Contas: várias contas, arquivar, ajuste de saldo.
- Cartões: limite, fechamento e vencimento, faturas, pagamento total ou parcial, reabertura, estorno, antecipação de parcelas.
- Planejamento: limite de gasto por categoria e mês, com alertas.
- Objetivos: aportes, retiradas e valor mensal necessário.
- Relatórios: por categoria, subcategoria, conta/cartão e tag; receitas x despesas; evolução do saldo.
- Categorias e subcategorias, tags.
- Importação CSV/OFX; exportação para Excel (.xlsx), PDF e CSV; backup e restauração.
- Tema claro/escuro, ocultar valores, uso offline.

## O que não tem (exigiria um servidor)

- Conexão automática com bancos (Open Finance).
- Login e sincronização entre aparelhos.
- Notificações com o app fechado (o aviso aparece ao abrir).
- Leitura de SMS ou notificações bancárias, assistente no WhatsApp, anexos e várias moedas (os dois últimos são possíveis sem servidor, mas ficaram de fora).

## Onde ficam os dados

Somente no navegador do aparelho (`localStorage`, chave `caderneta.v2`), sem criptografia. Faça backups em **Ajustes**.
