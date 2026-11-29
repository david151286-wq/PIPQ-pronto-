# O que mudou nesta versão

**Nome:** Eleva (Escalas, Louvores, Equipe, Vozes e Acordes). Ícones novos em `icons/` (provisórios).

**Ministérios de verdade:** a igreja cria a conta uma vez (primeiro a entrar vira administrador da igreja); ministérios são criados no app e guardados no Firestore; cada pessoa vê só os ministérios em que foi liberada (`memberships`). O app abre um ministério por vez; trocar recarrega.

**Controle fino:** papéis Administrador da igreja / Administrador do ministério / Líder / Membro, com permissões por pessoa (escalas, avisos, membros, repertório). Telas de Administração no app para escalas, avisos, membros, acessos, ministério, convite e igreja. As regras do Firestore aplicam as mesmas permissões.

**Configuração sem código:** o bloco `firebaseConfig` é colado no próprio app; link de convite com confirmação; Diagnóstico que confere login, regras e regras abertas demais.

**Planilha:** Apps Script com endpoint (web app) chamado pelo app, código e manifesto copiados já preenchidos, aba de aparelhos, e "fonte de edição" (app ou planilha) para uma não apagar a outra.

**Links nas músicas:** YouTube, Spotify, Deezer, cifra (Cifra Club ou outro) e letra (Letras.mus.br, Vagalume, Genius...). O formulário aceita colar qualquer link e descobre o site; link colado no campo errado vai para o lugar certo; aceita sem `https://`; só http(s). Dá para editar músicas já criadas (botão Editar). A planilha ganhou as colunas youtube, spotify, deezer, cifra e letra.

**Dados:** `data.js` agora é um modelo em branco (nada de nomes reais públicos); o exemplo foi para `exemplos/data.demo.js` (não publique).

**Testado:** sintaxe; interface no jsdom (todas as rotas); fluxos de igreja, ministério, permissões, admin, convite e assistente contra um Firebase **simulado**; funções puras do script.
**Não testado:** Firebase real, regras no emulador, Apps Script contra o Firestore real, login em iPhone.
