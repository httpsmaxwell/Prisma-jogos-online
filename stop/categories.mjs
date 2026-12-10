const groups = {
  'Clássicas': ['Nome masculino','Nome feminino','Sobrenome','Animal','Fruta','Verdura ou legume','Comida','Bebida','Cor','Objeto'],
  'Geografia': ['Cidade','Estado','País','Capital','Bairro','Rio','Praia','Lugar turístico','Lugar que existe no Brasil','Lugar que existe no mundo'],
  'Entretenimento': ['Filme','Série','Desenho animado','Anime','Personagem','Super-herói','Vilão','Jogo','Música','Cantor ou cantora'],
  'Cotidiano': ['Profissão','Marca','Empresa','Aplicativo','Roupa','Acessório','Material escolar','Móvel','Meio de transporte','Instrumento musical'],
  'Divertidas': ['Minha sogra é...','Motivo para faltar à escola','Desculpa para chegar atrasado','Coisa que dá medo','Coisa que dá vergonha','Presente ruim','Algo que irrita','Algo que faz barulho','Algo que fede','Algo que dá azar'],
  'Variadas': ['Esporte','Time de futebol','Parte do corpo','Flor ou planta','Inseto','Doce','Tempero','Palavra em inglês','Algo encontrado na cozinha','Algo encontrado no banheiro'],
};

export const CATEGORIES = Object.freeze(Object.entries(groups).flatMap(([group, labels]) => labels.map(label => Object.freeze({
  id:label.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/-$/,''), label, group,
}))));
export const ROUND_CATEGORY_COUNT = 8;
export const LETTERS = Object.freeze('ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split(''));
