import { supabase } from './supabase';

/** O que o amigo aprovado vê de um atleta (montado no banco por perfil_seguido). */
export interface PerfilSeguido {
  id: string; apelido: string; categoria: string | null; time: string | null;
  foto: string | null; papel: string | null;
  jogos: number; gols: number; assistencias: number; craque: number;
  lista: { dia: string; adversario: string; pro: number; contra: number; resultado: 'V' | 'E' | 'D' | null; penaltis: boolean;
    pen_pro: number | null; pen_contra: number | null; fase: string | null; campeonato: string | null; time: string;
    gols: number; assistencias: number; craque: boolean }[];
  titulos: { id: string; situacao: 'campeao' | 'vice' | 'terceiro'; nome: string; temporada: number; time: string }[];
  premios: { tipo: string; descricao: string | null; gols: number | null; campeonato: string | null; temporada: number | null }[];
  fotos_trofeus: { chave: string; caminho: string }[];
}

export async function carregarSeguido(id: string): Promise<PerfilSeguido> {
  const { data, error } = await supabase.rpc('perfil_seguido', { p_jogador: id });
  if (error) throw error;
  return data as PerfilSeguido;
}

/** Links temporários das imagens liberadas (foto do perfil, troféus e papel de parede). */
export async function linksDoSeguido(p: PerfilSeguido): Promise<{ foto?: string; papel?: string; trofeus: Record<string, string> }> {
  const caminhos = [p.foto, ...p.fotos_trofeus.map((f) => f.caminho)].filter((c): c is string => !!c && !c.startsWith('http'));
  const r: { foto?: string; papel?: string; trofeus: Record<string, string> } = { trofeus: {} };
  if (caminhos.length) {
    const { data } = await supabase.storage.from('fotos').createSignedUrls(caminhos, 3600);
    const mapa = Object.fromEntries((data ?? []).filter((x) => x.signedUrl).map((x) => [x.path, x.signedUrl]));
    if (p.foto) r.foto = p.foto.startsWith('http') ? p.foto : mapa[p.foto];
    for (const f of p.fotos_trofeus) if (mapa[f.caminho]) r.trofeus[f.chave] = mapa[f.caminho];
  }
  if (p.papel) {
    const [bucket, ...resto] = p.papel.split('/');
    const { data } = await supabase.storage.from(bucket).createSignedUrl(resto.join('/'), 3600);
    if (data?.signedUrl) r.papel = data.signedUrl;
  }
  return r;
}
