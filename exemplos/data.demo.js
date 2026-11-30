window.DATA = {
  ministry: {
    id: 'pipq',
    name: 'PIPQ Louvor',
    logoTitle: 'PIPQ',
    logoSub: 'Louvor',
    memberLimit: 30,
    teams: ['Louvor', 'Banda', 'Vocal', 'Mídia', 'Mesa de Som', 'Retorno', 'Projeção'],
    functions: ['Vocalista', 'Ministro', 'Violão', 'Guitarra', 'Baixo', 'Bateria', 'Teclados', 'Mídia', 'Mesa de Som', 'Talk', 'Retorno'],
    classifications: ['Louvor', 'Adoração', 'Ceia', 'Abertura', 'Encerramento', 'Instrumental']
  },

  members: [
    { id: 'm1', name: 'ADM', roles: ['Administrador'], admin: true },
    { id: 'm2', name: 'Andrey', roles: ['Bateria'] },
    { id: 'm3', name: 'Brunão', roles: ['Bateria'] },
    { id: 'm4', name: 'David Gomes', roles: [] },
    { id: 'm5', name: 'Elaine Joreles Mariano Vaz', roles: ['Mídia'] },
    { id: 'm6', name: 'Fabio dos Santos Gonçalves', roles: ['Violão', 'Baixo'] },
    { id: 'm7', name: 'Felipe Rosa', roles: ['Vocalista', 'Ministro'], admin: true },
    { id: 'm8', name: 'Fernando Barbosa', roles: ['Mesa de Som', 'Talk'] },
    { id: 'm9', name: 'Gabriel Figueiras', roles: [] },
    { id: 'm10', name: 'Gabriela Figueiras', roles: ['Vocal'] },
    { id: 'm11', name: 'Hellen Cristina', roles: ['Vocal'] },
    { id: 'm12', name: 'Isaque Lima', roles: ['Guitarra'] },
    { id: 'm13', name: 'João Vitor', roles: ['Baixo'] },
    { id: 'm14', name: 'Larissa Campos', roles: ['Vocal'] },
    { id: 'm15', name: 'Lucas Andrade', roles: ['Teclados'] },
    { id: 'm16', name: 'Marcos Vinícius', roles: ['Mídia'] },
    { id: 'm17', name: 'Natália Rocha', roles: ['Vocal'] },
    { id: 'm18', name: 'Paulo Henrique', roles: ['Retorno'] },
    { id: 'm19', name: 'Stéphannie Roza', roles: ['Vocal'] }
  ],

  notices: [
    {
      id: 'n1',
      title: 'Crescendo Juntos',
      author: 'Felipe Rosa',
      authorInitials: 'FR',
      pinned: true,
      date: '21 de novembro de 2026',
      time: '15:28',
      body: 'Da mesma forma, peço que cada Líder de Adoração compartilhe as canções com, no mínimo, 1 mês de antecedência. Isso permitirá que a equipe de Mídia também esteja ciente das músicas e possa se preparar adequadamente. Também peço que coloquem nas OBSERVAÇÕES das canções quem irá sola, para a equipe de som ajustar os microfones.\n\nHavendo alguma ideia, ou observação, por favor, entre em contato com a liderança.'
    },
    {
      id: 'n2',
      title: 'Ensaio geral de sábado',
      author: 'Felipe Rosa',
      authorInitials: 'FR',
      pinned: false,
      date: '18 de novembro de 2026',
      time: '19:40',
      body: 'Ensaio geral no sábado, às 17h, no templo. Levem as cifras impressas e os cabos que estiverem usando. A equipe de mídia estará presente para ajustar os retornos e testar o telão.'
    },
    {
      id: 'n3',
      title: 'Escala de dezembro já está no app',
      author: 'ADM',
      authorInitials: 'AD',
      pinned: false,
      date: '15 de novembro de 2026',
      time: '09:12',
      body: 'A escala de dezembro foi publicada. Confiram seus dias na aba Escalas e confirmem presença até a quinta-feira da semana anterior.'
    }
  ],

  birthdays: [
    { name: 'Stéphannie Roza', day: 24, month: 11, initials: 'SR' },
    { name: 'Fabio dos Santos Gonçalves', day: 8, month: 11, initials: 'FD' },
    { name: 'Elaine Joreles Mariano Vaz', day: 17, month: 12, initials: 'EJ' },
    { name: 'Gabriel Figueiras', day: 3, month: 12, initials: 'GF' }
  ],

  schedules: [
    {
      id: 'd1',
      date: '2026-11-29',
      services: [
        { id: 'sv1', name: 'Culto Matutino', time: '07:30', team: ['m2', 'm6', 'm8', 'm1', 'm7', 'm5', 'm17', 'm14', 'm12', 'm18'], confirmed: 4, songIds: ['sg1', 'sg2', 'sg9'], comments: 1 },
        { id: 'sv2', name: 'Culto Vespertino', time: '18:30', team: ['m3', 'm6', 'm8', 'm4', 'm7', 'm11', 'm15', 'm13', 'm10'], confirmed: 4, songIds: [], comments: 1 }
      ]
    },
    {
      id: 'd2',
      date: '2026-12-06',
      services: [
        { id: 'sv3', name: 'Culto Matutino', time: '08:30', team: ['m2', 'm6', 'm8', 'm1', 'm5', 'm17', 'm19', 'm9', 'm12'], confirmed: 1, songIds: [], comments: 0 }
      ]
    },
    {
      id: 'd3',
      date: '2026-11-22',
      services: [
        { id: 'sv0', name: 'Culto Matutino', time: '07:30', team: ['m2', 'm13', 'm8', 'm7', 'm5', 'm14', 'm12', 'm18'], confirmed: 8, songIds: ['sg3', 'sg6', 'sg10'], comments: 2 },
        { id: 'sv0b', name: 'Culto Vespertino', time: '18:30', team: ['m3', 'm6', 'm8', 'm11', 'm15', 'm10', 'm16'], confirmed: 7, songIds: ['sg4', 'sg7'], comments: 0 }
      ]
    }
  ],

  folders: [
    { id: 'f1', name: 'Cultos', description: 'Repertório dos cultos regulares' },
    { id: 'f2', name: 'Ensaios', description: 'Músicas em preparação' }
  ],

  songs: [
    {
      id: 'sg1', title: '63 (Ao Vivo)', artist: 'Novo Canto', album: 'Novo Canto, Vol. 2 (Ao Vivo)',
      classification: 'Louvor', key: 'G', bpm: 152, duration: '05:25', versions: 1, folder: 'f1',
      refs: {
        letra: 'https://www.letras.mus.br/ipalpha/63/',
        cifra: 'https://www.cifraclub.com.br/ipalpha/63/',
        spotify: 'https://open.spotify.com/',
        youtube: 'https://www.youtube.com/'
      }
    },
    {
      id: 'sg2', title: 'A Boa Parte (Ao Vivo)', artist: 'fhop music', album: 'A Boa Parte (Ao Vivo)',
      classification: 'Louvor', key: 'E', bpm: 72, duration: '06:12', versions: 1, folder: 'f1',
      refs: {
        letra: 'https://www.letras.mus.br/fhop-music/',
        cifra: 'https://www.cifraclub.com.br/fhop-music/',
        spotify: 'https://open.spotify.com/',
        youtube: 'https://www.youtube.com/'
      }
    },
    {
      id: 'sg3', title: 'A Bênção', artist: 'Gabriel Guedes de Almeida', album: 'A Bênção',
      classification: 'Adoração', key: 'Gm', bpm: 70, duration: '05:44', versions: 1, folder: 'f1',
      refs: {
        letra: 'https://www.letras.mus.br/gabriel-guedes/',
        cifra: 'https://www.cifraclub.com.br/gabriel-guedes/',
        spotify: 'https://open.spotify.com/',
        youtube: 'https://www.youtube.com/'
      }
    },
    {
      id: 'sg4', title: 'A Ele a Glória / Porque Ele Vive (Live 2020)', artist: 'Gabriela Rocha', album: 'Live 2020',
      classification: 'Louvor', key: 'C#m', bpm: 76, duration: '07:02', versions: 1, folder: 'f2',
      refs: {
        letra: 'https://www.letras.mus.br/gabriela-rocha/',
        cifra: 'https://www.cifraclub.com.br/gabriela-rocha/',
        spotify: 'https://open.spotify.com/',
        youtube: 'https://www.youtube.com/'
      }
    },
    {
      id: 'sg5', title: 'A Ele a Glória / Agnus Dei / Nada Além do Sangue', artist: 'Gabriela Rocha', album: 'Ao Vivo',
      classification: 'Adoração', key: 'F', bpm: 74, duration: '08:10', versions: 2, folder: 'f2',
      refs: {
        letra: 'https://www.letras.mus.br/gabriela-rocha/',
        cifra: 'https://www.cifraclub.com.br/gabriela-rocha/',
        spotify: 'https://open.spotify.com/',
        youtube: 'https://www.youtube.com/'
      }
    },
    {
      id: 'sg6', title: 'A Maior Certeza (Ao Vivo)', artist: 'NOVA', album: 'A Maior Certeza (Ao Vivo)',
      classification: 'Louvor', key: 'Ab', bpm: 82, duration: '05:18', versions: 1, folder: 'f1',
      refs: {
        letra: 'https://www.letras.mus.br/nova/',
        cifra: 'https://www.cifraclub.com.br/nova/',
        spotify: 'https://open.spotify.com/',
        youtube: 'https://www.youtube.com/'
      }
    },
    {
      id: 'sg7', title: 'Aclame ao Senhor (Ao Vivo)', artist: 'Marine Friesen', album: 'Aclame ao Senhor',
      classification: 'Louvor', key: 'F', bpm: 138, duration: '04:52', versions: 1, folder: 'f1',
      refs: {
        letra: 'https://www.letras.mus.br/marine-friesen/',
        cifra: 'https://www.cifraclub.com.br/marine-friesen/',
        spotify: 'https://open.spotify.com/',
        youtube: 'https://www.youtube.com/'
      }
    },
    {
      id: 'sg8', title: 'Águas Purificadoras', artist: 'Diante do Trono', album: 'Águas Purificadoras',
      classification: 'Adoração', key: 'D', bpm: 68, duration: '06:40', versions: 1, folder: 'f1',
      refs: {
        letra: 'https://www.letras.mus.br/diante-do-trono/',
        cifra: 'https://www.cifraclub.com.br/diante-do-trono/',
        spotify: 'https://open.spotify.com/',
        youtube: 'https://www.youtube.com/'
      }
    },
    {
      id: 'sg9', title: 'Bondade de Deus', artist: 'Isaías Saad', album: 'Bondade de Deus',
      classification: 'Adoração', key: 'G', bpm: 74, duration: '06:05', versions: 1, folder: 'f1',
      refs: {
        letra: 'https://www.letras.mus.br/isaias-saad/',
        cifra: 'https://www.cifraclub.com.br/isaias-saad/',
        spotify: 'https://open.spotify.com/',
        youtube: 'https://www.youtube.com/'
      }
    },
    {
      id: 'sg10', title: 'Casa do Pai', artist: 'Aline Barros', album: 'Casa do Pai',
      classification: 'Louvor', key: 'C', bpm: 140, duration: '04:20', versions: 1, folder: 'f2',
      refs: {
        letra: 'https://www.letras.mus.br/aline-barros/',
        cifra: 'https://www.cifraclub.com.br/aline-barros/',
        spotify: 'https://open.spotify.com/',
        youtube: 'https://www.youtube.com/'
      }
    },
    {
      id: 'sg11', title: 'Deus é Deus', artist: 'Delino Marçal', album: 'Deus é Deus',
      classification: 'Adoração', key: 'Bb', bpm: 72, duration: '05:36', versions: 1, folder: 'f1',
      refs: {
        letra: 'https://www.letras.mus.br/delino-marcal/',
        cifra: 'https://www.cifraclub.com.br/delino-marcal/',
        spotify: 'https://open.spotify.com/',
        youtube: 'https://www.youtube.com/'
      }
    },
    {
      id: 'sg12', title: 'Ele Vem', artist: 'Marcus Salles', album: 'Ele Vem',
      classification: 'Louvor', key: 'A', bpm: 144, duration: '05:02', versions: 1, folder: 'f2',
      refs: {
        letra: 'https://www.letras.mus.br/marcus-salles/',
        cifra: 'https://www.cifraclub.com.br/marcus-salles/',
        spotify: 'https://open.spotify.com/',
        youtube: 'https://www.youtube.com/'
      }
    }
  ],

  threads: {
    sv1: [
      {
        author: 'Felipe Rosa', initials: 'FR', date: '21 de novembro de 2026', time: '15:28', mine: false,
        text: 'Da mesma forma, peço que cada Líder de Adoração compartilhe as canções com, no mínimo, 1 mês de antecedência. Isso permitirá que a equipe de Mídia também esteja ciente das músicas e possa se preparar adequadamente. Também peço que coloquem nas OBSERVAÇÕES das canções quem irá sola, para a equipe de som ajustar os microfones.\n\nHavendo alguma ideia, ou observação, por favor, entre em contato com a liderança.'
      },
      {
        author: 'Fernando Barbosa', initials: 'FB', date: '22 de novembro de 2026', time: '09:14', mine: false,
        text: 'Boa noite! Desculpa qualquer transtorno!\nSó pra deixar claro!\nNão tirei o que vocês colocaram, hehe — só ajustei a ordem pra caber no tempo do culto.'
      },
      {
        author: 'Você', initials: 'VC', date: '22 de novembro de 2026', time: '09:22', mine: true,
        text: 'Perfeito, obrigado! Já atualizei o repertório aqui no app com a ordem nova.'
      }
    ],
    sv2: [
      {
        author: 'Elaine Joreles', initials: 'EJ', date: '22 de novembro de 2026', time: '18:02', mine: false,
        text: 'Pessoal, o telão do vespertino vai usar a versão nova das letras. Quem for solo, me avisa até sexta para eu deixar as passagens prontas.'
      }
    ],
    sv3: [
      {
        author: 'ADM', initials: 'AD', date: '25 de novembro de 2026', time: '10:30', mine: false,
        text: 'Lembrando que o ensaio do dia 6 de dezembro começa 8h, uma hora antes do culto. Quem puder chegar 7h30 para passagem de som, agradeço!'
      }
    ]
  }
};
