/** Ícones de traço fino do Craque da Vez (substituem os emojis). Sempre na cor do texto em volta. */
const D: Record<string, React.ReactNode> = {
  bola: <><circle cx="12" cy="12" r="9" /><path d="m12 7.5 4 2.9-1.5 4.6h-5L8 10.4zM12 3v4.5M20.6 9.6l-4.6.8M17.6 19.2l-3-4.2M6.4 19.2l3-4.2M3.4 9.6l4.6.8" /></>,
  luva: <path d="M7 11V6.5a1.5 1.5 0 0 1 3 0V10M10 9V4.5a1.5 1.5 0 0 1 3 0V9M13 9V5.5a1.5 1.5 0 0 1 3 0V11M16 9.5a1.5 1.5 0 0 1 3 0V14a7 7 0 0 1-7 7h-1a5 5 0 0 1-4-2l-2.5-3.5A1.5 1.5 0 0 1 7 14z" />,
  trofeu: <path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 21h8M9 17h6" />,
  medalha: <><circle cx="12" cy="15" r="5" /><path d="M8.5 11.5 6 3h4l2 5 2-5h4l-2.5 8.5" /></>,
  estrela: <path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z" />,
  agenda: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></>,
  local: <><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z" /><circle cx="12" cy="10" r="2.5" /></>,
  editar: <path d="M4 20h4L19 9l-4-4L4 16zM14 6l4 4" />,
  lixeira: <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />,
  camera: <><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></>,
  imagem: <><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="9" cy="10" r="2" /><path d="m21 16-5-5-9 9" /></>,
  cadeado: <><rect x="5" y="10" width="14" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></>,
  sino: <path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0" />,
  coracao: <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />,
  comentario: <path d="M4 5h16v11H9l-5 4z" />,
  relogio: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  escudo: <path d="M12 3 4 6v6c0 4.5 3.4 7.8 8 9 4.6-1.2 8-4.5 8-9V6z" />,
  bandeira: <path d="M5 21V4M5 4h12l-2 4 2 4H5" />,
  check: <path d="m5 12 5 5 9-10" />,
  x: <path d="M6 6l12 12M18 6 6 18" />,
  mais: <path d="M12 5v14M5 12h14" />,
  menos: <path d="M5 12h14" />,
  usuario: <><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></>,
  usuarios: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c1.2-3.4 3.8-5 6.5-5s5.3 1.6 6.5 5M16 4.5a3.5 3.5 0 0 1 0 7M18 15c1.8.6 3 2.2 3.5 5" /></>,
  grafico: <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />,
  documento: <path d="M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6" />,
  baixar: <path d="M12 4v11M7 10l5 5 5-5M5 20h14" />,
  compartilhar: <><circle cx="18" cy="5" r="2.5" /><circle cx="6" cy="12" r="2.5" /><circle cx="18" cy="19" r="2.5" /><path d="m8.2 10.8 7.6-4.4M8.2 13.2l7.6 4.4" /></>,
  alerta: <path d="M12 4 2.5 20h19zM12 10v4M12 17v.5" />,
  olho: <><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>,
  bloquear: <><circle cx="12" cy="12" r="9" /><path d="m5.6 5.6 12.8 12.8" /></>,
  whatsapp: <path d="M4 20l1.3-4A8 8 0 1 1 8 18.7zM9 9.5c.3 2 1.8 4.2 4.5 5l1.3-1.2 1.7.8-.4 1.6c-3.6.4-7.6-3.4-7.3-7l1.6-.5.8 1.7z" />,
  apito: <><circle cx="9" cy="14" r="5" /><path d="M13 11h8v3h-5M9 9V5" /></>,
  celular: <><rect x="7" y="2" width="10" height="20" rx="2" /><path d="M11 18h2" /></>,
  email: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></>,
  digital: <path d="M12 11v3a9 9 0 0 1-1.5 5M8.5 8.5A5 5 0 0 1 17 12v1.5a14 14 0 0 1-1 5M6 11a6 6 0 0 1 .7-2.8M7 15a12 12 0 0 1-.6 3M12 7a5 5 0 0 0-1 .1M4 9.5a9 9 0 0 1 15.5-3M20 12v1.5" />,
  chuteira: <path d="M3 7v8a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2c0-2-1.5-3.1-3.5-3.6L13 10l-3-4C8.500 7.500 6 7.800 3 7zM6 17v3M11.500 17v3M17.500 17v3M10.800 11.200l1.700-1.700M13.300 12.300l1.500-1.700" />,
  camisa: <path d="M8 4 3 7l2 4 2-1v10h10V10l2 1 2-4-5-3a4 4 0 0 1-8 0z" />,
  prancheta: <><rect x="5" y="4" width="14" height="17" rx="2" /><path d="M9 4V2.500h6V4M13.500 14.500l3 3M16.500 14.500l-3 3M11 10.500c2 .3 3 1 3.500 2" /><circle cx="9" cy="10" r="1.500" /></>,
  casa: <path d="M4 11 12 4l8 7v9h-5v-6H9v6H4z" />,
  sair: <path d="M5 19 19 5M9 5h10v10" />,
  instalar: <><rect x="7" y="2" width="10" height="20" rx="2" /><path d="M12 7v7M9 11l3 3 3-3" /></>,
};

export type NomeIcone = keyof typeof D | string;

export function Ic({ n, t = 18, className, rotulo }: { n: NomeIcone; t?: number; className?: string; rotulo?: string }) {
  return (
    <svg className={'ic' + (className ? ' ' + className : '')} width={t} height={t} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" role={rotulo ? 'img' : undefined} aria-label={rotulo} aria-hidden={rotulo ? undefined : true}>
      {D[n] ?? D.bola}
    </svg>
  );
}
