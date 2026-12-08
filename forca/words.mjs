export const WORDS = Object.freeze([
  ['Animais','GATO','CACHORRO','ELEFANTE','GIRAFA','TARTARUGA','BORBOLETA','TUCANO','CAPIVARA','CAMELO','PINGUIM','JACARE','COELHO'],
  ['Comidas','BANANA','ABACAXI','MORANGO','MELANCIA','PIPOCA','LASANHA','TAPIOCA','BRIGADEIRO','CHOCOLATE','MANDIOCA','QUEIJO','CENOURA'],
  ['Objetos','CADEIRA','MOCHILA','TELEFONE','GUARDA-CHUVA','CANETA','BICICLETA','COMPUTADOR','TESOURA','ESPELHO','RELOGIO','VIOLAO','CADERNO'],
  ['Natureza','FLORESTA','CACHOEIRA','MONTANHA','OCEANO','DESERTO','PRIMAVERA','ARCO-IRIS','TROVAO','PLANETA','GIRASSOL','SEMENTE','VULCAO'],
  ['Lugares','BIBLIOTECA','ESCOLA','PRAIA','CINEMA','MUSEU','HOSPITAL','CASTELO','AEROPORTO','RESTAURANTE','TEATRO','MERCADO','ESTADIO'],
  ['Esportes','FUTEBOL','NATACAO','VOLEIBOL','BASQUETE','CICLISMO','GINASTICA','HANDEBOL','ATLETISMO','ESGRIMA','SURFE','TENIS','CAPOEIRA'],
].flatMap(([category,...words])=>words.map(word=>Object.freeze({word,category}))));
export const WORD_CATEGORIES = Object.freeze([...new Set(WORDS.map(item=>item.category))]);
export function pickWord(random=Math.random,category=''){
  const pool=category?WORDS.filter(item=>item.category===category):WORDS;
  if(!pool.length)throw new Error('Categoria não encontrada.');
  const value=Number(random());
  return {...pool[Math.min(pool.length-1,Math.max(0,Math.floor((Number.isFinite(value)?value:0)*pool.length)))]};
}
