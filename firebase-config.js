// Configuração do Firebase do salão (projeto agenda-online).
// Esses valores não são senha: eles só dizem ao app qual projeto do Firebase usar.
// A proteção dos dados fica nas regras de segurança (arquivo firestore.rules).
export default {
  apiKey: "AIzaSyAXW7ILkLKfpmuykaPPYnEOcyBOnZS4BdQ",
  authDomain: "agenda-online-manicure-284a6.firebaseapp.com",
  projectId: "agenda-online-manicure-284a6",
  storageBucket: "agenda-online-manicure-284a6.firebasestorage.app",
  messagingSenderId: "669784248962",
  appId: "1:669784248962:web:c3cd2a40712b76a2bd9a9b"
};

// Endereço do script do Google (Apps Script) que repassa os avisos para o ntfy.
// O ntfy.sh não aceita mais avisos mandados direto das páginas, então eles passam por esse script.
export const AVISO_URL = "https://script.google.com/macros/s/AKfycbw5lPNbpcvAokvL5yLPgzJPU63yV1BK2nbYmapUGxU1cX4sZ3_Hy_a3sMKdVQsM7dDVhQ/exec";
