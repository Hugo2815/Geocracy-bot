import { useEffect, useState } from "react";

type T = { id: number; ville?: string; dept?: string; joueur?: string; alliance?: string; statut?: string; obsolete?: number };
const all = (v: (string | undefined)[]) => [...new Set(v.filter(Boolean) as string[])].sort((a, b) => a.localeCompare(b, "fr"));
const ally = (t: T) => t.alliance?.trim() || "Sans alliance";

export default function Territoires({ token }: { token: string }) {
  const [rows, setRows] = useState<T[]>([]);
  const [updated, setUpdated] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [f, setF] = useState({ q: "", alliance: "", dept: "", statut: "" });

  useEffect(() => {
    const load = () => fetch("/api/territoires", { headers: { Authorization: "Bearer " + token } })
      .then(r => { if (!r.ok) throw new Error(); return r.json(); })
      .then(d => { setRows(d.rows); setUpdated(d.updated); setError(""); })
      .catch(() => setError("Chargement impossible (reconnectez-vous si la session a expiré)."));
    load();
    const timer = setInterval(load, 60000);
    return () => clearInterval(timer);
  }, [token]);

  const active = rows.filter(t => !Number(t.obsolete));
  const shown = active.filter(t =>
    [t.ville, t.joueur, t.alliance, t.dept].join(" ").toLowerCase().includes(f.q.toLowerCase()) &&
    (!f.alliance || ally(t) === f.alliance) && (!f.dept || t.dept === f.dept) && (!f.statut || t.statut === f.statut));
  const ranking = all(active.map(ally)).map(a => [a, active.filter(t => ally(t) === a).length] as const).sort((a, b) => b[1] - a[1]);
  const select = (key: "alliance" | "dept" | "statut", label: string, values: string[]) =>
    <select value={f[key]} onChange={e => setF({ ...f, [key]: e.target.value })}>
      <option value="">{label}</option>{values.map(v => <option key={v}>{v}</option>)}
    </select>;

  if (error) return <p className="error">{error}</p>;
  if (!updated) return <div className="card">En attente du premier envoi du bot.</div>;
  return <>
    <div className="card">{active.length} territoires · {all(active.map(t => t.joueur)).length} joueurs · {all(active.map(t => t.alliance)).length} alliances · {all(active.map(t => t.dept)).length} départements<br /><small>Dernier envoi : {new Date(updated * 1000).toLocaleString("fr-FR")}</small></div>
    <div className="card">{ranking.slice(0, 10).map(([a, n]) => <button key={a} className={f.alliance === a ? "on" : ""} onClick={() => setF({ ...f, alliance: f.alliance === a ? "" : a })}>{a} ({n})</button>)}</div>
    <div className="card">
      <input placeholder="Ville, joueur, alliance…" value={f.q} onChange={e => setF({ ...f, q: e.target.value })} />
      {select("alliance", "Toutes les alliances", all(active.map(ally)))}
      {select("dept", "Tous les départements", all(active.map(t => t.dept)))}
      {select("statut", "Tous les statuts", all(active.map(t => t.statut)))}
    </div>
    <div className="card"><p>{shown.length} résultat(s), 500 affichés au maximum</p>
      <table><thead><tr><th>Ville</th><th>Dépt</th><th>Joueur</th><th>Alliance</th><th>Statut</th></tr></thead>
        <tbody>{shown.slice(0, 500).map(t => <tr key={t.id}><td>{t.ville}</td><td>{t.dept || "—"}</td><td>{t.joueur || "—"}</td><td>{ally(t)}</td><td>{t.statut || "—"}</td></tr>)}</tbody></table></div>
  </>;
}
