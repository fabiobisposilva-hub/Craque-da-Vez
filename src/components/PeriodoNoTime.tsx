/** Campos "Começou em" e "Jogou até" (deixar "até" vazio = time atual). */
export function PeriodoNoTime({ inicio, fim, onChange }: { inicio: string; fim: string; onChange: (v: { inicio: string; fim: string }) => void }) {
  const hoje = new Date().toISOString().slice(0, 10);
  return (
    <div className="pilha" style={{ gap: 6 }}>
      <div className="grade-2 campos-elenco">
        <label className="campo-mini">
          <span>Começou a jogar em</span>
          <input type="date" max={hoje} value={inicio} onChange={(e) => onChange({ inicio: e.target.value, fim })} />
        </label>
        <label className="campo-mini">
          <span>Jogou até</span>
          <input type="date" min={inicio || undefined} max={hoje} value={fim} onChange={(e) => onChange({ inicio, fim: e.target.value })} />
        </label>
      </div>
      <p className="muted small">{fim ? '🏁 Time finalizado: aparece abaixo dos times atuais.' : '✅ Deixe "Jogou até" em branco se ele ainda joga neste time (time atual).'}</p>
    </div>
  );
}
