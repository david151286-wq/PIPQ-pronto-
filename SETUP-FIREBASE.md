# Eleva — guia de instalação (sem mexer em código)

Cada igreja usa o **próprio projeto Firebase** (gratuito). Assim os dados de uma igreja nunca se misturam com os de outra. A mesma cópia hospedada do app serve para várias igrejas: cada aparelho guarda a configuração do projeto da sua igreja.

## 1. Hospedar o app (uma vez)
Publique esta pasta em qualquer hospedagem com **HTTPS** (GitHub Pages, Netlify, Cloudflare Pages ou Firebase Hosting). **Não publique a pasta `exemplos/`** (ela tem dados de demonstração). Mantenha `firestore.rules` e `planilha/` publicados: o app copia esses arquivos para você.

## 2. Criar o projeto Firebase (uns 10 minutos)
1. Entre em [console.firebase.google.com](https://console.firebase.google.com) e crie um projeto (pode desligar o Google Analytics).
2. Na visão geral, toque em **`</>`** (app da Web) e registre o app. Copie o bloco **firebaseConfig**.
3. **Authentication > Método de login**: ative **Google**.
4. **Authentication > Configurações > Domínios autorizados**: adicione o endereço onde o app está hospedado (sem `https://`).
5. **Firestore Database > Criar banco de dados**: escolha **modo de produção** e uma região (ex.: `southamerica-east1`).
6. **Firestore > Regras**: apague o conteúdo, cole o texto do arquivo `firestore.rules` e **Publicar**. (No app, o botão "Copiar regras do app" do Diagnóstico faz a cópia.)

## 3. Conectar o app
1. Abra o app. Na tela inicial toque em **Conectar à sua equipe** e cole o bloco `firebaseConfig`.
2. Toque em **Entrar com Google**. Como é a primeira pessoa, o app pede o **nome da igreja**: você vira o administrador da igreja.
3. Se algo falhar, abra **Conta e sincronização > Diagnóstico**: ele diz o que falta (login, regras, banco) e abre a página certa do console.

## 4. Criar ministérios e liberar pessoas
1. **Início > Ministérios > Adicionar** cria um ministério (só administradores da igreja).
2. **Administração > Acessos** libera cada pessoa pelo e-mail Google e define o papel.
3. **Administração > Convite** gera o link para mandar à equipe. Quem abrir confirma a conexão e entra com o Google; só entra se o e-mail estiver liberado.

## 5. Papéis e permissões

| | Vê tudo, confirma a própria presença, conversa, adiciona músicas | Escalas | Avisos | Membros | Apagar músicas | Acessos, ministério, planilha, convite |
|---|---|---|---|---|---|---|
| Membro | sim | – | – | – | – | – |
| Líder | sim | sim | sim | sim | sim | – |
| Administrador do ministério | sim | sim | sim | sim | sim | sim |
| Administrador da igreja | todos os ministérios + criar ministérios e outros administradores da igreja | | | | | |

No **ajuste fino** de cada pessoa dá para ligar só o que ela precisa (por exemplo, só avisos). Quem é administrador da igreja enxerga todos os ministérios, inclusive as conversas.

## 6. Planilha Google (opcional)
Veja `planilha/LEIAME-PLANILHA.md`. Em **Administração > Ministério**, escolha **onde a liderança edita**: no app ou na planilha. Só uma fonte edita de cada vez.

## Cuidados
- Gratuito até 50 mil leituras por dia no Firestore. Equipes de algumas dezenas de pessoas ficam longe disso.
- O app registra e-mail, plataforma e último acesso de cada aparelho (visível só para administradores). Avise a equipe (LGPD).
- A configuração do Firebase (apiKey etc.) não é segredo; quem protege os dados são as **regras** do passo 2.6. Confira sempre pelo Diagnóstico.
- Não há backup automático. Exporte o Firestore pelo console de vez em quando (ou ative o backup agendado).
