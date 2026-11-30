# Planilha Google (opcional)

Serve para quem prefere montar escalas, avisos, membros e acessos numa planilha. O Firestore continua sendo o que o app lê; a planilha só **envia** para ele.

**Regra de ouro:** em **Administração > Ministério > Onde a liderança edita**, escolha **Na planilha Google**. Enquanto estiver em "No app", o script se recusa a enviar (para a planilha não apagar o que foi feito no app, e vice-versa).

## Configurar (uma vez)
Tudo é guiado em **Administração > Planilha Google**:
1. Abra uma planilha nova **na conta Google que é dona do projeto Firebase**.
2. **Extensões > Apps Script**: apague o código e cole o do botão **Copiar código do script** (já vem com o projeto, o ministério e a senha preenchidos).
3. Em ⚙ **Configurações do projeto**, marque "Mostrar appsscript.json" e cole o do botão **Copiar manifesto**.
4. Execute **prepararPlanilha** (autorize o acesso). Ela cria as abas.
5. **Implantar > Nova implantação > App da Web**: executar como **você**, acesso **Qualquer pessoa**. Copie o endereço que termina em `/exec`.
6. No app, cole o endereço, **Salvar** e **Testar conexão**.

Se o teste der erro 403: em Apps Script, **Configurações do projeto > Projeto do Google Cloud > Alterar projeto** e informe o número do projeto Firebase (Configurações do projeto > Geral).

## Abas
| Aba | Colunas |
|---|---|
| Config | chave, valor (nome, sigla, subtitulo, equipes, funcoes, classificacoes; listas separadas por vírgula) |
| Acessos | email, nome, papel (admin, lider ou membro), id_membro (opcional) |
| Membros | id, nome, funcoes |
| Escalas | data, id_culto, culto, horario, equipe, musicas (ids separados por vírgula) |
| Avisos | id, titulo, autor, fixado, data, hora, texto |
| Musicas | id, titulo, artista, tom, classificacao, youtube, spotify, deezer, cifra, letra (links; pode colar sem o https://) |
| Dispositivos | preenchida pelo script (aparelhos que entraram) |

## Uso
- **No app:** Administração > Planilha Google > **Enviar planilha para o app agora**.
- **Na planilha:** menu **Eleva > Enviar tudo para o app**.
- **Atualizar lista de aparelhos:** preenche a aba Dispositivos (e-mail, plataforma, instalado, último acesso).
- Remover uma linha de Acessos e enviar **corta o acesso** da pessoa. Escalas, avisos, membros e acessos que sumiram da planilha são apagados do app; músicas só são criadas ou atualizadas.

## Cuidados
- Uma música com o mesmo `id` que foi editada no app é sobrescrita pelo que está na planilha no próximo envio.
- A **senha de integração** protege o endereço da implantação. Quem tiver o endereço e a senha consegue enviar dados para o seu Firestore; não compartilhe a planilha nem o script com quem não for da liderança.
- A aba Dispositivos tem e-mails (LGPD).
