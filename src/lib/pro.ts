import { useEffect, useState } from 'react';
import { supabase } from './supabase';

/**
 * Modo Pro. A regra de verdade fica no banco (funções familia_pro e exigir_pro):
 * aqui é só para a tela saber o que mostrar.
 * O Pro vale para todos os atletas da família: basta um responsável do atleta ter o Pro válido.
 */

export interface MeuPlano { plano: 'gratis' | 'pro'; valido_ate: string | null }

const cache = new Map<string, boolean>();

/** A família deste atleta tem o Pro? (null enquanto carrega) */
export function useFamiliaPro(jogadorId: string | undefined | null): boolean | null {
  const [pro, setPro] = useState<boolean | null>(jogadorId ? cache.get(jogadorId) ?? null : null);
  useEffect(() => {
    if (!jogadorId) return;
    let vivo = true;
    supabase.rpc('familia_pro', { j: jogadorId }).then(({ data }) => {
      const v = data === true;
      cache.set(jogadorId, v);
      if (vivo) setPro(v);
    });
    return () => { vivo = false; };
  }, [jogadorId]);
  return pro;
}

export async function meuPlano(): Promise<MeuPlano> {
  const { data } = await supabase.from('contas_plano').select('plano, valido_ate').maybeSingle();
  const p = data as MeuPlano | null;
  if (!p || p.plano !== 'pro' || (p.valido_ate && new Date(p.valido_ate) < new Date())) return { plano: 'gratis', valido_ate: p?.valido_ate ?? null };
  return p;
}

/** O erro veio da trava do Pro no banco? */
export const ehErroPro = (e: unknown) => /PRO_NECESSARIO/.test(String((e as { message?: string })?.message ?? e));

/** Pagamento: preparado, mas desligado (pagamento_config.ligado = false). */
export interface ConfigPagamento { ligado: boolean; provedor: 'mercadopago' | 'stripe' | null; preco_centavos: number | null }
export async function configPagamento(): Promise<ConfigPagamento> {
  const { data } = await supabase.from('pagamento_config').select('ligado, provedor, preco_centavos').maybeSingle();
  return (data as ConfigPagamento | null) ?? { ligado: false, provedor: null, preco_centavos: null };
}

/**
 * Ponto de entrada do pagamento (Mercado Pago ou Stripe, com Pix e cartão).
 * Enquanto o pagamento estiver desligado, não faz nada: a ativação é manual pelo administrador.
 * Quando for ligar: criar a função no servidor que gera o link de pagamento e, no aviso de pagamento
 * aprovado, grava contas_plano com origem 'pagamento'.
 */
export async function iniciarAssinatura(cfg: ConfigPagamento): Promise<'desligado'> {
  if (!cfg.ligado) return 'desligado';
  return 'desligado';
}

export const precoTexto = (centavos: number | null) =>
  centavos ? (centavos / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) : '[PREÇO]';

/** Como saiu o gol (tabela gols.tipo). */
export const TIPO_GOL: Record<string, string> = { pe_direito: 'Pé direito', pe_esquerdo: 'Pé esquerdo', cabeca: 'Cabeça', peito: 'Peito', voleio: 'Voleio', bicicleta: 'Bicicleta', desviado: 'Bola desviada', olimpico: 'Olímpico', falta: 'Falta', penalti: 'Pênalti', outro: 'Outro', sem_info: 'Sem detalhe' };
