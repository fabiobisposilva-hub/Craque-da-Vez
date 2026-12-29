import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { carregarSeguido, linksDoSeguido, type PerfilSeguido } from '../lib/seguido';
import { Erro } from './Comuns';
import { Ic } from './Icone';
import { esquecerSeguir, mensagemDeErro, seguirGuardado, supabase } from '../lib/supabase';
import { iniciais } from '../lib/tipos';

interface Seguidor { usuario_id: string; nome: string; situacao: 'pedido' | 'seguindo'; desde: string }

/** Link fixo de seguir do atleta (cria na primeira vez; com novo=true troca o código e o antigo para de valer). */
export async function linkDeSeguir(jogadorId: string, novo = false): Promise<string> {
  const { data, error } = await supabase.rpc('link_de_seguir', { p_jogador: jogadorId, p_novo: novo });
  if (error) throw error;
  return `${location.origin}/?seguir=${data as string}`;
}

export const mensagemSeguir = (apelido: string, link: string) =>
  `Segue o ${apelido} no Craque da Vez! ⚽\n\nToque no link, crie sua conta e peça para seguir. A família aprova e você acompanha os jogos, gols e troféus:\n${link}`;

/** A família escolhe se os amigos que seguem veem as fotos (começa desligado). */
function FotosParaAmigos({ jogadorId, nome }: { jogadorId: string; nome: string }) {
  const [ligado, setLigado] = useState<boolean | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  useEffect(() => {
    supabase.from('jogadores').select('amigos_veem_fotos').eq('id', jogadorId).maybeSingle()
      .then(({ data }) => setLigado(!!(data as { amigos_veem_fotos?: boolean } | null)?.amigos_veem_fotos));
  }, [jogadorId]);
  if (ligado === null) return null;
  async function mudar(v: boolean) {
    setErro(null);
    const { error } = await supabase.from('jogadores').update({ amigos_veem_fotos: v }).eq('id', jogadorId);
    if (error) return setErro(mensagemDeErro(error));
    setLigado(v);
  }
  return (
    <>
      <label className="aceite">
        <input type="checkbox" checked={ligado} onChange={(e) => mudar(e.target.checked)} />
        <span>Os amigos podem ver as fotos de {nome}: foto do perfil, papel de parede e fotos dos troféus. Desligado, eles veem só as iniciais.</span>
      </label>
      <Erro msg={erro} />
    </>
  );
}

/** Amigos que seguem o atleta: pedidos para aprovar, quem já segue e o link de seguir. */
export function Seguidores({ jogadorId, nome }: { jogadorId: string; nome: string }) {
  const [lista, setLista] = useState<Seguidor[]>([]);
  const [link, setLink] = useState<string | null>(null);
  const [ativo, setAtivo] = useState(false);
  const [existe, setExiste] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [removendo, setRemovendo] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    const [s, l] = await Promise.all([
      supabase.rpc('seguidores_do_jogador', { p_jogador: jogadorId }),
      supabase.from('links_seguir').select('codigo, ativo').eq('jogador_id', jogadorId).maybeSingle(),
    ]);
    if (s.error) setErro(mensagemDeErro(s.error)); else setLista(s.data as Seguidor[]);
    setAtivo(!!l.data?.ativo); setExiste(!!l.data);
    setLink(l.data?.ativo ? `${location.origin}/?seguir=${l.data.codigo}` : null);
  }, [jogadorId]);
  useEffect(() => { carregar(); }, [carregar]);

  async function decidir(usuario: string, acao: 'aprovar' | 'recusar' | 'remover') {
    setErro(null);
    const { error } = await supabase.rpc('decidir_seguidor', { p_jogador: jogadorId, p_usuario: usuario, p_acao: acao });
    if (error) setErro(mensagemDeErro(error));
    setRemovendo(null);
    carregar();
  }
  async function gerar(novo: boolean) {
    setErro(null); setAviso(null);
    if (novo && !confirm('Gerar um link novo? O link antigo para de funcionar (quem já segue continua seguindo).')) return;
    try { await linkDeSeguir(jogadorId, novo); carregar(); } catch (e) { setErro(mensagemDeErro(e as Error)); }
  }
  async function desligar() {
    if (!confirm('Desligar o link? Ninguém novo consegue pedir para seguir até você ligar de novo.')) return;
    const { error } = await supabase.rpc('desligar_link_seguir', { p_jogador: jogadorId });
    if (error) setErro(mensagemDeErro(error)); else carregar();
  }
  async function enviar() {
    if (!link) return;
    const texto = mensagemSeguir(nome, link);
    try {
      if (navigator.share) { await navigator.share({ title: 'Craque da Vez', text: texto }); return; }
      await navigator.clipboard.writeText(texto);
      setAviso('Mensagem copiada. Cole no WhatsApp para enviar.');
    } catch { /* cancelado */ }
  }

  const pedidos = lista.filter((s) => s.situacao === 'pedido');
  const seguindo = lista.filter((s) => s.situacao === 'seguindo');

  return (
    <section className="cartao pilha">
      <div className="secao-titulo">
        <h3>Amigos que seguem {nome}</h3>
        <span className="muted small num">{seguindo.length} seguindo</span>
      </div>
      <p className="muted small">Amigos aprovados veem <b>o apelido, os jogos que já aconteceram e a Sala de troféus</b>. Não veem nome completo, data de nascimento, cidade, as outras fotos nem local e horário dos próximos jogos.</p>
      <FotosParaAmigos jogadorId={jogadorId} nome={nome} />

      {pedidos.length > 0 && (
        <div className="pilha" style={{ gap: 8 }}>
          <span className="selo">Pedindo para seguir</span>
          {pedidos.map((s) => (
            <div key={s.usuario_id} className="membro">
              <div className="avatar" style={{ width: 40, height: 40, fontSize: 14, borderWidth: 2 }}>{iniciais(s.nome)}</div>
              <div className="cresce" style={{ minWidth: 0 }}>
                <b>{s.nome}</b>
                <div className="chips" style={{ marginTop: 6 }}>
                  <button className="chip" onClick={() => decidir(s.usuario_id, 'aprovar')}>Aprovar</button>
                  <button className="chip" onClick={() => decidir(s.usuario_id, 'recusar')}>Recusar</button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {seguindo.map((s) => (
        <div key={s.usuario_id} className="membro">
          <div className="avatar" style={{ width: 40, height: 40, fontSize: 14, borderWidth: 2 }}>{iniciais(s.nome)}</div>
          <div className="cresce" style={{ minWidth: 0 }}>
            <b>{s.nome}</b>
            <p className="muted small">segue desde {new Date(s.desde).toLocaleDateString('pt-BR')}</p>
            {removendo === s.usuario_id ? (
              <div className="chips" style={{ marginTop: 6 }}>
                <span className="small">Remover {s.nome}?</span>
                <button className="chip" onClick={() => decidir(s.usuario_id, 'remover')}>Sim, remover</button>
                <button className="chip" onClick={() => setRemovendo(null)}>Cancelar</button>
              </div>
            ) : <button className="chip" style={{ marginTop: 6 }} onClick={() => setRemovendo(s.usuario_id)}>Remover</button>}
          </div>
        </div>
      ))}

      {ativo && link ? (
        <div className="pilha" style={{ gap: 8 }}>
          <span className="selo">Link de seguir</span>
          <input readOnly value={link} onFocus={(e) => e.currentTarget.select()} aria-label="Link de seguir" />
          <button className="btn btn-primario" onClick={enviar}><Ic n="compartilhar" t={18} /> Enviar link para amigos</button>
          {aviso && <p className="muted small">{aviso}</p>}
          <div className="chips">
            <button className="chip" onClick={() => gerar(true)}>Gerar link novo</button>
            <button className="chip" onClick={desligar}>Desligar link</button>
          </div>
          <p className="muted small">É o mesmo link para todos. Cada pessoa que pedir aparece aqui e só entra se você aprovar.</p>
        </div>
      ) : (
        <button className="btn btn-fantasma" onClick={() => gerar(false)}>{existe ? 'Ligar o link de seguir de novo' : 'Criar link de seguir'}</button>
      )}
      <Erro msg={erro} />
    </section>
  );
}

/** Quem abriu um link de seguir: depois de entrar, faz o pedido e avisa. */
export function SeguirPendente() {
  const [msg, setMsg] = useState<{ titulo: string; texto: string } | null>(null);
  useEffect(() => {
    const codigo = seguirGuardado();
    if (!codigo) return;
    // não mandar para "Cadastre seu craque": quem chegou aqui veio para seguir
    try { sessionStorage.setItem('craque:boas-vindas', '1'); } catch { /* */ }
    supabase.rpc('pedir_para_seguir', { p_codigo: codigo }).then(({ data, error }) => {
      esquecerSeguir();
      if (error) return setMsg({ titulo: 'Não deu para seguir', texto: mensagemDeErro(error) });
      const r0 = (data as { apelido: string | null; situacao: string }[])[0];
      if (!r0) return;
      const r = { ...r0, apelido: r0.apelido || 'atleta' };
      if (r.situacao === 'familia') setMsg({ titulo: `Você já é da família do ${r.apelido}`, texto: 'Você já acompanha tudo dele por aqui.' });
      else if (r.situacao === 'seguindo') setMsg({ titulo: `Você já segue o ${r.apelido}`, texto: 'Os números dele aparecem no Início.' });
      else setMsg({ titulo: 'Pedido enviado!', texto: `A família do ${r.apelido} precisa aprovar. Assim que aprovarem, ele aparece no seu Início.` });
    });
  }, []);
  if (!msg) return null;
  return (
    <div className="ajustar-foto" role="dialog" aria-modal="true" aria-label={msg.titulo} onClick={() => setMsg(null)}>
      <div className="cartao pilha" style={{ width: 'min(92vw, 380px)', gap: 10, textAlign: 'center' }} onClick={(e) => e.stopPropagation()}>
        <h3>{msg.titulo}</h3>
        <p className="muted small">{msg.texto}</p>
        <button className="btn btn-primario" onClick={() => setMsg(null)}>Ok</button>
      </div>
    </div>
  );
}

type Cartao = { p: PerfilSeguido; foto: string | undefined };

/** Atletas que eu sigo (o que a família liberou) e pedidos aguardando. */
export function QuemEuSigo({ meuId, excluir }: { meuId: string | null; excluir: Set<string> }) {
  const [lista, setLista] = useState<Cartao[]>([]);
  const [aguardando, setAguardando] = useState(0);
  const chave = [...excluir].sort().join(',');
  useEffect(() => {
    if (!meuId) return;
    let vivo = true;
    (async () => {
      const [s, p] = await Promise.all([
        supabase.rpc('quem_eu_sigo'),
        supabase.from('pedidos_seguir').select('jogador_id').eq('usuario_id', meuId),
      ]);
      if (!vivo) return;
      setAguardando(p.data?.length ?? 0);
      const ids = ((s.data as string[] | null) ?? []).filter((id) => !chave.includes(id));
      const cartoes = await Promise.all(ids.map(async (id) => {
        try { const x = await carregarSeguido(id); return { p: x, foto: (await linksDoSeguido({ ...x, papel: null, fotos_trofeus: [] })).foto }; } catch { return null; }
      }));
      if (vivo) setLista(cartoes.filter((c): c is Cartao => !!c));
    })();
    return () => { vivo = false; };
  }, [meuId, chave]);

  if (!lista.length && !aguardando) return null;
  return (
    <section className="cartao pilha" style={{ gap: 12 }} aria-label="Quem eu sigo">
      <h3 className="linha" style={{ gap: 6 }}><Ic n="usuarios" /> Quem eu sigo</h3>
      {lista.map(({ p, foto }) => {
        const titulos = p.titulos.filter((t) => t.situacao === 'campeao').length;
        const u = p.lista[0];
        return (
          <Link key={p.id} to={`/seguindo/${p.id}`} className="pilha" style={{ gap: 8, textDecoration: 'none', color: 'inherit' }}>
            <div className="linha" style={{ gap: 14 }}>
              <div className="avatar grande">{foto ? <img src={foto} alt="" /> : iniciais(p.apelido)}</div>
              <div className="cresce" style={{ minWidth: 0 }}>
                <h2>{p.apelido}</h2>
                <p className="muted small">{[p.categoria, p.time].filter(Boolean).join(' · ')}</p>
                <p className="small" style={{ marginTop: 4 }}>{p.gols} gol{p.gols === 1 ? '' : 's'} · {p.assistencias} assist.{titulos ? ` · ${titulos} título${titulos > 1 ? 's' : ''}` : ''}</p>
              </div>
              <span className="seta" aria-hidden="true">›</span>
            </div>
            {u && (
              <p className="small" style={{ borderTop: '1px solid var(--border)', paddingTop: 8 }}>
                Último jogo: <b>{u.time} {u.pro} × {u.contra} {u.adversario}</b>
                {(u.gols > 0 || u.assistencias > 0 || u.craque) && <span className="muted"> · {[u.gols > 0 && `${u.gols} gol${u.gols > 1 ? 's' : ''}`, u.assistencias > 0 && `${u.assistencias} assist.`, u.craque && 'craque do jogo ⭐'].filter(Boolean).join(' · ')}</span>}
              </p>
            )}
          </Link>
        );
      })}
      {aguardando > 0 && <p className="muted small">{aguardando === 1 ? '1 pedido para seguir' : `${aguardando} pedidos para seguir`} aguardando a família aprovar.</p>}
    </section>
  );
}
