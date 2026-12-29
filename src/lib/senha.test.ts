import { describe, expect, it } from 'vitest';
import { mensagemSenhaRecusada, problemaDaSenha } from './senha';

describe('senha nova', () => {
  it('aceita 8+ caracteres com letras e números', () => {
    expect(problemaDaSenha('craque10')).toBeNull();
    expect(problemaDaSenha('Bola2026 gol!')).toBeNull();
  });
  it('recusa curta, só letras ou só números', () => {
    expect(problemaDaSenha('abc123')).not.toBeNull();
    expect(problemaDaSenha('somenteletras')).not.toBeNull();
    expect(problemaDaSenha('12345678')).not.toBeNull();
    expect(problemaDaSenha('')).not.toBeNull();
  });
  it('traduz a recusa do Supabase', () => {
    const r = 'A senha precisa ter pelo menos 8 caracteres, com letras e números.';
    expect(mensagemSenhaRecusada({ code: 'weak_password', message: 'Password should contain at least one character of each: abcdefghijklmnopqrstuvwxyz, 0123456789', reasons: ['characters'] })).toBe(r);
    expect(mensagemSenhaRecusada({ message: 'Password should be at least 8 characters.' })).toBe(r);
    expect(mensagemSenhaRecusada({ code: 'weak_password', message: 'x', reasons: ['pwned'] })).toMatch(/vazamentos/);
    expect(mensagemSenhaRecusada({ message: 'Invalid login credentials' })).toBeNull();
  });
});
