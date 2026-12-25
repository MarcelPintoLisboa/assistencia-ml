# Acessos, empresas, permissões e exclusão lógica

## Ativar na base de dados (uma vez)

1. Abra o projeto no [Supabase](https://supabase.com/dashboard) → **SQL Editor** → **New query**.
2. Cole todo o arquivo `supabase/migrations/20261124_equipe_e_permissoes.sql` e clique em **Run**.
3. A consulta final do script lista os usuários com a empresa (`owner_id`), o campo `admin` e `trocar_senha`. A tabela também aparece em **Table Editor → assistencia_usuarios**.

Depois rode também `supabase/migrations/20261225_empresas_e_acessos.sql`, que cria o cadastro de empresas e permite que uma pessoa tenha acesso a várias (já inclui o que havia no 20261224). Na primeira execução ele também leva todos os produtos já cadastrados para a FLYGAMES; a origem de cada um fica em `assistencia_produtos_movidos`.

O script `supabase/migrations/20261226_ordens_opcionais.sql` torna a ordem de serviço opcional por empresa. Ela começa desligada em todas; o administrador liga em Minha empresa, ou o administrador geral na criação e na edição, em Empresas. Desligar só esconde as telas, sem apagar nenhuma OS.

O script `supabase/migrations/20261227_fornecedores.sql` cria o cadastro de fornecedores e o fornecedor (opcional) de cada produto.

O script `supabase/migrations/20261228_controle_de_acessos.sql` ativa o controle de acessos (ver abaixo). Começa com tudo liberado.

Depois do 20261225, **não rode de novo** o 20261124 nem o 20261224: eles trazem as regras antigas. Quem já usava o app e tinha dados vira automaticamente dono e administrador da própria empresa.

Antes de rodar o script, o app continua funcionando como antes (cada conta com os próprios dados), mas as telas de acesso mostram um aviso pedindo o script.

## Como o acesso funciona

- **Não existe mais "Criar conta" no app.** O login tem só e-mail e senha.
- O **administrador geral** (mapl11@hotmail.com) entra em todas as empresas e é o único que cria, edita e exclui empresas, em **Menu → Cadastro admin → Empresas**.
- Os usuários são cadastrados em **Menu → Cadastro admin → Usuários → Adicionar usuário**: o administrador de cada empresa cadastra para a empresa dele, e o administrador geral, para qualquer uma (em **Menu → Cadastro admin → Empresas**, tocar em uma empresa abre os usuários dela). Informe:
  - nome, e-mail e uma **senha provisória** (o app sugere uma, que pode ser trocada);
  - em quais empresas a pessoa entra e a permissão em cada uma: **Usuário** ou **Administrador**.
- No primeiro acesso, a pessoa entra com a senha provisória e o app **obriga a criar uma senha própria** antes de continuar. Depois ela pode trocar a senha em **Menu → Conta → Trocar senha**.
- O **administrador de uma empresa** faz tudo o que o administrador geral faz, mas só nas empresas em que é administrador: cadastra usuários, muda permissões, desativa acessos e gera nova senha provisória. Exceções: criar e excluir empresas, e gerar senha para quem também usa outra empresa ou outro app da ML Softwares (a senha é a mesma em todos).
- **Trocar de empresa**: quem tem acesso a mais de uma vê o botão ⇄ no Painel, no Menu e no menu lateral. Clientes, ordens, agenda, tipos, produtos, vendas, etiquetas e documentos são sempre só da empresa aberta. A escolha vale para aquele aparelho.
- **Excluir uma empresa** remove o acesso dos usuários e tira a empresa das listas, mas os dados continuam no banco (`assistencia_cad_empresas.excluida_em`). Ninguém exclui a empresa que está usando nem a do administrador geral.
- Quem entra com um e-mail sem acesso liberado vê a tela "Sem acesso liberado".
- Se o e-mail já tinha login em outro app da ML Softwares, o acesso é liberado e a pessoa entra com a senha que já usa.

A conta de login é criada direto pela base de dados, já confirmada, então não chega e-mail de confirmação. Como o app não usa mais o cadastro público, você pode desligar **Authentication → Sign In / Providers → Allow new users to sign up** no Supabase, se nenhum outro app da ML Softwares depender dele.

## Tabela assistencia_usuarios

Uma linha por pessoa **e** empresa.

| Coluna | O que é |
|---|---|
| `email` | login da pessoa |
| `nome` | nome mostrado no app |
| `admin` | `true` = administrador da empresa, `false` = usuário |
| `ativo` | `false` = acesso desativado |
| `trocar_senha` | `true` = ainda usa a senha provisória |
| `owner_id` | empresa (`assistencia_cad_empresas.id`) |
| `user_id` | conta de login da pessoa (igual a `owner_id` para o dono, nas empresas antigas) |

O dono da empresa e o administrador geral não podem ser rebaixados nem removidos.

## Permissões

| Ação | Admin geral | Admin da empresa | Usuário |
|---|---|---|---|
| OS, clientes, agenda, vendas, documentos e etiquetas | ✔ | ✔ | ✔ |
| Cadastrar e editar produtos | ✔ | ✔ | ✔ (sem ver o custo) |
| Cadastrar e editar fornecedores | ✔ | ✔ | ✔ |
| Excluir fornecedor (só sem produtos) | ✔ | ✔ | — |
| Excluir produto (exclusão lógica), cancelar venda | ✔ | ✔ | — |
| Indicadores, custo e margem | ✔ | ✔ | — |
| Empresa (nome e logo), modelos de etiqueta | ✔ | ✔ | — |
| Adicionar e remover usuários da própria empresa | ✔ | ✔ | — |
| Entrar em todas as empresas, criar e excluir empresas | ✔ | — | — |
| Gerar nova senha provisória | ✔ | ✔ (quem só usa as empresas dele) | — |

### Controle de acessos

Em **Menu/Configurações → Controle de acessos**, que só o administrador vê, dá para bloquear funções para os usuários comuns: vendas, produtos, exportar e importar produtos, indicadores de produtos, tipos, fornecedores, clientes, agenda e ordens de serviço. Vale para todos os usuários comuns da empresa aberta; administradores sempre acessam tudo. A tabela acima mostra o que cada um pode fazer com tudo liberado.

A lista fica em `assistencia_loja.bloqueios`, e o banco só aceita mudança feita por administrador. O bloqueio das telas é feito pelo app, não pelas regras do banco. Quem está com o app aberto vê a mudança ao abrir de novo.

No banco, os acessos só mudam pela função `assistencia_definir_acessos`, que confere essas regras. O app envia a empresa aberta no cabeçalho `x-empresa` e a função `assistencia_dono` confere se a pessoa tem acesso a ela; sem acesso, o banco não devolve nem grava nada. As demais permissões da tabela acima são aplicadas pelo app.

## Exclusão lógica de produtos

Excluir um produto marca `excluido = true` (e `excluido_em`) em vez de apagar. O produto some das listas e não pode mais ser vendido, mas as vendas antigas continuam apontando para ele.

## Estoque

O app nunca coloca no carrinho nem registra uma venda com quantidade acima do estoque. A regra é conferida ao tocar no produto, nos botões de quantidade e de novo ao finalizar a venda. Cadastre o produto e o estoque antes de vender.
