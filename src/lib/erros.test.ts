import { describe, expect, it } from 'vitest';
import { ERRO_GENERICO, ERRO_REDE, mensagemTecnica } from './erros';

describe('mensagemTecnica', () => {
  it('esconde erros do banco', () => {
    expect(mensagemTecnica('new row violates row-level security policy for table "jogadores"')).toBe(ERRO_GENERICO);
    expect(mensagemTecnica('permission denied for function atleta_pelo_nome')).toBe(ERRO_GENERICO);
    expect(mensagemTecnica('')).toBe(ERRO_GENERICO);
  });
  it('avisa quando é a internet', () => {
    expect(mensagemTecnica('TypeError: Failed to fetch')).toBe(ERRO_REDE);
  });
  it('deixa passar as mensagens do app', () => {
    expect(mensagemTecnica('Você só pode colocar no time os seus jogadores.')).toBeNull();
    expect(mensagemTecnica('Muitas tentativas de código. Espere uma hora e tente de novo.')).toBeNull();
  });
});
