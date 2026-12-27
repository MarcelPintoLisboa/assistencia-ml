# Acessos, empresas, permissões e exclusão lógica

## Ativar na base de dados (uma vez)

1. Abra o projeto no [Supabase](https://supabase.com/dashboard) → **SQL Editor** → **New query**.
2. Cole todo o arquivo `supabase/migrations/20261124_equipe_e_permissoes.sql` e clique em **Run**.
3. A consulta final do script lista os usuários com a empresa (`owner_id`), o campo `admin` e `trocar_senha`. A tabela também aparece em **Table Editor → assistencia_usuarios**.

Depois rode também `supabase/migrations/20261225_empresas_e_acessos.sql`, que cria o cadastro de empresas e permite que uma pessoa tenha acesso a várias (já inclui o que havia no 20261224). Na primeira execução ele também leva todos os produtos já cadastrados para a FLYGAMES; a origem de cada um fica em `assistencia_produtos_movidos`.

O script `supabase/migrations/20261226_ordens_opcionais.sql` torna a ordem de serviço opcional por empresa. Ela começa desligada em todas; o administrador liga em Minha empresa, ou o administrador geral na criação e na edição, em Empresas. Desligar só esconde as telas, sem apagar nenhuma OS.

O script `supabase/migrations/20261227_fornecedores.sql` cria o cadastro de fornecedores e o fornecedor (opcional) de cada produto.

O script `supabase/migrations/20261228_controle_de_acessos.sql` prepara o controle de acessos da 1.16. Rode em seguida `20261229_impostos.sql` e `20261230_niveis_de_acesso.sql`, que ativa os níveis de acesso (ver abaixo).

O script `supabase/migrations/20261229_impostos.sql` cria o cadastro de impostos estaduais e federais e guarda em cada venda quanto do total é de cada um. O total da venda não muda.

O script `supabase/migrations/20261231_trava_por_empresa.sql` garante no banco que cada empresa só veja e altere os próprios cadastros, mesmo que uma tabela tenha outra regra mais aberta. Não altera nenhum dado.

O script `supabase/migrations/20270101_desempenho.sql` cria os índices das consultas feitas ao abrir o app. Não altera nenhum dado nem regra de acesso.

O script `supabase/migrations/20270102_registro_de_acoes.sql` ativa o registro de ações (ver abaixo). Só conta o que for feito depois de rodar.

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
| `nivel` | nível de acesso (`assistencia_niveis.id`); vazio = padrão |
| `ativo` | `false` = acesso desativado |
| `trocar_senha` | `true` = ainda usa a senha provisória |
| `owner_id` | empresa (`assistencia_cad_empresas.id`) |
| `user_id` | conta de login da pessoa (igual a `owner_id` para o dono, nas empresas antigas) |

O dono da empresa e o administrador geral não podem ser rebaixados nem removidos.

## Permissões e níveis de acesso

- **Administrador geral** e **administrador da empresa** fazem tudo na empresa. Só eles cadastram usuários, níveis e impostos e alteram os dados da empresa. Só o geral cria e exclui empresas.
- As outras pessoas têm um **nível de acesso** em cada empresa. Sem escolher um, vale o nível **Usuário (padrão)**.

Em **Menu/Configurações → Níveis de acesso** (só administradores), o administrador cria níveis (há modelos de Vendedor, Estoquista, Técnico e Só consulta), altera o padrão e liga ou desliga cada ação. O nível de cada pessoa é escolhido no cadastro dela, em **Usuários**.

| Área | Ações | O padrão não pode |
|---|---|---|
| Vendas | ver, registrar, dar desconto, cancelar, ver faturamento e indicadores | cancelar, ver faturamento e indicadores |
| Produtos | ver, cadastrar, editar, ajustar estoque, ver custo/margem/lucro, exportar e importar, indicadores, excluir | ver custo, excluir |
| Tipos | cadastrar e editar, excluir | excluir |
| Fornecedores | ver, cadastrar e editar, excluir (só sem produtos) | excluir |
| Clientes | ver, cadastrar e editar, excluir | — |
| Agenda | ver, criar/editar/concluir, excluir | — |
| Ordens de serviço | ver, abrir e editar, mudar a situação, modelos de etiqueta, excluir | modelos de etiqueta |

A primeira ação de cada área abre a área: sem ela, as outras não valem. Quem está com o app aberto vê a mudança ao abrir de novo.

**No banco** (script `20261230_niveis_de_acesso.sql`; tabela `assistencia_niveis`, coluna `assistencia_usuarios.nivel`): cadastrar, alterar, excluir e cancelar sem permissão é recusado. **Só no app**: esconder telas, custo e lucro, bloquear desconto, tipos novos e a diferença entre editar um produto e só ajustar o estoque. Os dados da empresa continuam sendo enviados ao aparelho de todos os usuários dela.

Os bloqueios da versão 1.16 (`assistencia_loja.bloqueios`) viram o nível padrão da empresa quando o script é rodado.

No banco, os acessos só mudam pelas funções `assistencia_definir_acessos` e `assistencia_definir_acessos_e_niveis`, que conferem essas regras. O app envia a empresa aberta no cabeçalho `x-empresa` e a função `assistencia_dono` confere se a pessoa tem acesso a ela; sem acesso, o banco não devolve nem grava nada.

## Registro de ações

Em **Menu/Configurações → Registro de ações**, o administrador vê o que cada pessoa fez na empresa aberta: cadastrar, alterar (com o valor antes e depois), cancelar, excluir, entrar, sair, abrir o app, exportar produtos, gerar documento e trocar senha.

- Cadastros, vendas, usuários e níveis são registrados pelo **banco**, por gatilhos em cada tabela. Vale para qualquer versão do app e também para o que for feito no Supabase (aparece como "Sistema").
- Entrar, sair, abrir, exportar, gerar documento e trocar senha são avisados pelo **app**. Sem internet na hora, essas ações não são registradas.
- Ninguém altera nem apaga a tabela `assistencia_registro` pelo app. Fotos aparecem só como "(imagem)" e senhas nunca são gravadas.
- O registro não é apagado sozinho e guarda os dados de clientes excluídos. Para atender a um pedido de exclusão de dados pessoais, apague também as linhas do cliente nele, pelo SQL Editor.

## Exclusão lógica de produtos

Excluir um produto marca `excluido = true` (e `excluido_em`) em vez de apagar. O produto some das listas e não pode mais ser vendido, mas as vendas antigas continuam apontando para ele.

## Estoque

O app nunca coloca no carrinho nem registra uma venda com quantidade acima do estoque. A regra é conferida ao tocar no produto, nos botões de quantidade e de novo ao finalizar a venda. Cadastre o produto e o estoque antes de vender.
