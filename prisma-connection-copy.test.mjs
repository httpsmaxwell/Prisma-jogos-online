import test from 'node:test';
import assert from 'node:assert/strict';
import * as UI from './prisma-connection.mjs';
test('entrada inicial não promete sala salva nem mostra identificação técnica',()=>{
 for(const message of ['Recuperando sua identificação…','Criando sala persistente…','Recuperando a sala…','Criando sala da turma…','Recuperando a turma…','Recuperando sala…','Recuperando sua sala…','Conectando ao servidor…','Tentando novamente (2/3)…'])assert.equal(UI.connectionStatusText(message),'Conectando à sala…');
});
test('recuperação de sala confirmada tem mensagem única',()=>{
 for(const message of ['Recuperando sua identificação…','Recuperando a sala…','Reconectando ao servidor de salas…'])assert.equal(UI.connectionStatusText(message,{confirmed:true}),'Reconectando… Sua sala continua salva.');
});
test('erros e avisos de partida são preservados',()=>{
 for(const message of ['','Sala não encontrada.','Digite seu nome.','Um jogador entrou na sala.','Aguardando seu amigo…','Salvando as regras da partida…','−2 pontos por saída.'])assert.equal(UI.connectionStatusText(message,{confirmed:true}),message);
});
