/* ------------------------------------------------------------------ *
 *  MODELO PARA UMA NOVA IGREJA                                        *
 *                                                                     *
 *  Para usar: renomeie este arquivo para data.js (substituindo o de   *
 *  exemplo) e ajuste só o bloco "ministry". Escalas, membros, avisos  *
 *  e músicas vêm da planilha de administração (pasta planilha/).      *
 *                                                                     *
 *  Não coloque nomes, aniversários ou mensagens reais neste arquivo:  *
 *  ele é público para quem souber o endereço do app, mesmo sem login. *
 * ------------------------------------------------------------------ */
window.DATA = {
  ministry: {
    id: 'minha-igreja',
    name: 'Meu Ministério de Louvor',
    logoTitle: 'MML',
    logoSub: 'Louvor',
    memberLimit: 30,
    teams: ['Louvor', 'Banda', 'Vocal', 'Mídia', 'Mesa de Som'],
    functions: ['Vocalista', 'Ministro', 'Violão', 'Guitarra', 'Baixo', 'Bateria', 'Teclados', 'Mídia', 'Mesa de Som'],
    classifications: ['Louvor', 'Adoração', 'Ceia', 'Abertura', 'Encerramento', 'Instrumental']
  },
  members: [],
  notices: [],
  birthdays: [],
  schedules: [],
  songs: [],
  folders: [
    { id: 'f1', name: 'Geral', description: 'Todas as músicas' }
  ],
  threads: {}
};
