import { afterEach, describe, expect, it, vi } from 'vitest';
import { escolherVibracao, nivelVibracao, padraoVibracao, vibrar } from './vibrar';

function aparelho(vibrate?: (p: number[]) => boolean) {
  const m = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => m.set(k, v) });
  vi.stubGlobal('navigator', vibrate ? { vibrate } : {});
}
afterEach(() => vi.unstubAllGlobals());

describe('vibrar', () => {
  it('usa os tempos combinados; Média é o dobro; Desligada é nada', () => {
    expect(padraoVibracao('toque', 'suave')).toEqual([12]);
    expect(padraoVibracao('sucesso', 'suave')).toEqual([15, 45, 30]);
    expect(padraoVibracao('erro', 'suave')).toEqual([25, 35, 25, 35, 25]);
    expect(padraoVibracao('sucesso', 'media')).toEqual([30, 90, 60]);
    expect(padraoVibracao('toque', 'desligada')).toBeNull();
  });
  it('começa em Suave e respeita a escolha guardada', () => {
    const v = vi.fn(() => true);
    aparelho(v);
    expect(nivelVibracao()).toBe('suave');
    vibrar('toque');
    escolherVibracao('media'); vibrar('toque');
    escolherVibracao('desligada'); vibrar('toque');
    expect(v.mock.calls).toEqual([[[12]], [[24]]]);
  });
  it('não dá erro em aparelho sem vibração', () => {
    aparelho();
    expect(() => vibrar('erro')).not.toThrow();
  });
});
