/* ------------------------------------------------------------------ *
 *  Este arquivo é OPCIONAL.                                          *
 *                                                                    *
 *  O jeito normal de conectar o Eleva ao Firebase é pelo próprio     *
 *  app: abra o app, toque em "Conectar à sua equipe" e cole o bloco  *
 *  firebaseConfig. A configuração fica guardada neste aparelho.      *
 *                                                                    *
 *  Só preencha aqui se quiser distribuir uma cópia do app já         *
 *  conectada a um projeto (todos os aparelhos usariam estas chaves). *
 *  Mantenha os valores de exemplo para usar o assistente do app.     *
 * ------------------------------------------------------------------ */

window.FIREBASE_CONFIG = {
  apiKey: 'COLE_AQUI_API_KEY',
  authDomain: 'seu-projeto.firebaseapp.com',
  projectId: 'seu-projeto',
  storageBucket: 'seu-projeto.appspot.com',
  messagingSenderId: '000000000000',
  appId: '1:000000000000:web:0000000000000000000000'
};

/* Opcional: fixa o ministério aberto (normalmente o app descobre sozinho). */
window.APP_CONFIG = {
  productName: 'Eleva'
};
