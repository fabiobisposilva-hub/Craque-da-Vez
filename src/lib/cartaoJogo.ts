import type { Jogo } from './tipos';
import { desenharLogo } from './artes';

/** Monta a imagem do jogo para compartilhar (sem foto da criança, só apelido e números). */
export async function gerarCartaoJogo(o: {
  jogo: Jogo; nomeTime: string; corTime?: string | null; campeonato?: string | null; fase?: string | null;
  apelido?: string; gols?: number; assistencias?: number; craque?: boolean;
  /** Time de adultos: quem fez os gols (da súmula), ex.: ['Fábio (2)', 'João'] */
  goleadores?: string[];
}): Promise<Blob> {
  const W = 1080, H = 1350;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d')!;
  await document.fonts.load('800 120px "Barlow Condensed"').catch(() => {});
  const display = '"Barlow Condensed", "Arial Narrow", sans-serif', corpo = 'Inter, Arial, sans-serif';
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0B2A4A'); g.addColorStop(1, '#01162C');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  // faixa da fase (final, semi, 3º)
  const fase = o.jogo.fase;
  const faixa = fase === 'final' ? ['GRANDE FINAL', '#D4A93C', '#1A1300'] : fase === 'semifinal' ? ['SEMIFINAL', '#B9C3D0', '#121821'] : fase === 'terceiro' ? ['DISPUTA DE 3º E 4º', '#B07445', '#FFFFFF'] : null;
  x.textAlign = 'center';
  x.fillStyle = '#8797AC'; x.font = `600 34px ${corpo}`;
  x.fillText(new Date(o.jogo.data_hora).toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' }).toUpperCase(), W / 2, 150);
  if (o.campeonato) { x.fillStyle = '#D4A93C'; x.font = `700 40px ${corpo}`; x.fillText(o.campeonato.toUpperCase(), W / 2, 210); }
  if (faixa) { x.fillStyle = faixa[1]; x.fillRect(240, 250, 600, 80); x.fillStyle = faixa[2]; x.font = `800 52px ${display}`; x.fillText(faixa[0], W / 2, 308); }
  // times e placar
  const y = 600;
  x.font = `800 64px ${display}`; x.fillStyle = '#EEF2F7';
  const corta = (t: string) => (t.length > 16 ? t.slice(0, 15) + '…' : t).toUpperCase();
  x.fillText(corta(o.nomeTime), W / 2, y - 150);
  x.fillStyle = '#EEF2F7'; x.font = `800 64px ${display}`; x.fillText(corta(o.jogo.adversario), W / 2, y + 230);
  x.font = `800 260px ${display}`; x.fillStyle = '#FFFFFF';
  x.fillText(`${o.jogo.gols_pro}  ${o.jogo.gols_contra}`, W / 2, y + 100);
  x.fillStyle = '#8797AC'; x.font = `800 120px ${display}`; x.fillText('-', W / 2, y + 60);
  if (o.jogo.penaltis && o.jogo.penaltis_pro != null) { x.font = `600 38px ${corpo}`; x.fillStyle = '#C9D3DF'; x.fillText(`(${o.jogo.penaltis_pro} × ${o.jogo.penaltis_contra} nos pênaltis)`, W / 2, y + 310); }
  // destaque do atleta
  if (o.apelido && ((o.gols ?? 0) > 0 || (o.assistencias ?? 0) > 0 || o.craque)) {
    x.fillStyle = 'rgba(255,255,255,0.06)'; x.fillRect(140, 1010, 800, 150);
    x.fillStyle = '#EEF2F7'; x.font = `800 60px ${display}`;
    const partes = [(o.gols ?? 0) > 0 ? `${o.gols} GOL${o.gols === 1 ? '' : 'S'}` : '', (o.assistencias ?? 0) > 0 ? `${o.assistencias} ASSIST.` : '', o.craque ? 'CRAQUE DO JOGO' : ''].filter(Boolean).join(' · ');
    x.fillText(o.apelido.toUpperCase(), W / 2, 1070);
    x.fillStyle = '#D4A93C'; x.font = `700 40px ${corpo}`; x.fillText(partes, W / 2, 1130);
  }
  // gols do time (súmula do técnico, só times adultos)
  else if (o.goleadores?.length) {
    x.fillStyle = 'rgba(255,255,255,0.06)'; x.fillRect(100, 1000, 880, 160);
    x.fillStyle = '#D4A93C'; x.font = `800 40px ${display}`; x.fillText('⚽ GOLS', W / 2, 1050);
    x.fillStyle = '#EEF2F7';
    let tam = 44; const linha = o.goleadores.join(' · ').toUpperCase();
    do { x.font = `700 ${tam}px ${corpo}`; tam -= 2; } while (x.measureText(linha).width > 840 && tam > 22);
    x.fillText(linha, W / 2, 1115);
  }
  // marca
  await desenharLogo(x, W / 2 - 75, 1180, 150);
  x.textAlign = 'center';
  x.fillStyle = '#8797AC'; x.font = `600 24px ${corpo}`; x.fillText('craquedavez.vercel.app', W / 2, 1335);
  return new Promise((ok, erro) => c.toBlob((b) => (b ? ok(b) : erro(new Error('Não consegui gerar a imagem.'))), 'image/png'));
}

/** Compartilha a imagem (WhatsApp etc.) ou, se o celular não deixar, baixa o arquivo. */
export async function compartilharImagem(blob: Blob, nome: string, texto: string) {
  const arquivo = new File([blob], nome, { type: blob.type || 'image/png' });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare?.({ files: [arquivo] })) { await navigator.share({ files: [arquivo], text: texto }); return; }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = nome; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
