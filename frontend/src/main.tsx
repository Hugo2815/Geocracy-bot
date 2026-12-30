import { useCallback, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "./style.css";
import Territoires from "./Territoires";

type Row = Record<string, any>;
const pages = ["Vue générale", "Missions", "Réparations", "Journal", "territoires", "joueurs", "alliances", "troupes"];

async function api(path: string, token: string, method = "GET", body?: unknown) {
  const r = await fetch("/api/" + path, { method, headers: { "Content-Type": "application/json", Authorization: "Bearer " + token }, body: body ? JSON.stringify(body) : undefined });
  const data = await r.json();
  if (!r.ok) throw new Error(typeof data.detail === "string" ? data.detail : "Saisie invalide");
  return data;
}

function App() {
  const [token, setToken] = useState("");
  const [role, setRole] = useState("");
  const [page, setPage] = useState(pages[0]);
  const [o, setO] = useState<Row>({ agents: [], missions: [], repairs: [], events: [] });
  const [data, setData] = useState<Row>({ columns: [], rows: [] });
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const isData = pages.indexOf(page) > 3;
  const isAdmin = role === "admin";
  const fail = (e: Error) => setError(e.message);

  const load = useCallback(() => {
    if (!token) return;
    api("overview", token).then(setO).catch(fail);
    if (isData && page !== "territoires") api(`data/${page}?search=${encodeURIComponent(search)}`, token).then(setData).catch(fail);
  }, [token, page, search, isData]);

  useEffect(() => { load(); const t = setInterval(load, 10000); return () => clearInterval(t); }, [load]);
  useEffect(() => {
    if (!token) return;
    const ws = new WebSocket(location.origin.replace("http", "ws") + "/ws");
    ws.onopen = () => ws.send(token);
    ws.onmessage = () => load();
    return () => ws.close();
  }, [token, load]);

  const act = (path: string, method: string, body: unknown) => api(path, token, method, body).then(() => { setError(""); load(); }).catch(fail);

  if (!token) return <main><h1>GEOCRACY</h1>
    <input type="password" placeholder="Mot de passe (Entrée)" onKeyDown={e => {
      if (e.key === "Enter") api("login", "", "POST", { password: e.currentTarget.value }).then(d => { setToken(d.token); setRole(d.role); setError(""); }).catch(fail);
    }} /><p className="error">{error}</p></main>;

  return <div className="shell">
    <nav><b>GEOCRACY</b>{pages.map(p => <button key={p} className={p === page ? "on" : ""} onClick={() => { setPage(p); setData({ columns: [], rows: [] }); }}>{p}</button>)}</nav>
    <main><h2>{page}</h2><p className="error">{error}</p>
      {page === pages[0] && <>
        <div className="card">{o.agents.length} agent(s) · {o.agents.filter((a: Row) => a.state === "error").length} en erreur · {o.missions.filter((m: Row) => m.status === "running").length} mission(s) en cours</div>
        {o.agents.length === 0 && <div className="card">Pont non connecté : aucune donnée reçue du bot.</div>}
        {o.agents.map((a: Row) => <div className="card" key={a.name}><b>{a.name}</b> · <span className={a.state === "error" ? "error" : ""}>{a.state}</span><br />{a.detail}<br /><small>{new Date(a.updated * 1000).toLocaleString("fr-FR")}</small></div>)}
      </>}
      {page === "Missions" && <>
        {isAdmin && <div className="card"><input placeholder="Agent" id="agent" /> <input placeholder="Mission (Entrée)" onKeyDown={e => {
          if (e.key === "Enter") act("missions", "POST", { title: e.currentTarget.value, agent: (document.getElementById("agent") as HTMLInputElement).value });
        }} /></div>}
        {o.missions.map((m: Row) => <div className="card" key={m.id}>#{m.id} {m.title} · {m.agent} · {m.status}<p>{m.result}</p>
          {isAdmin && [["pending", "Relancer"], ["suspended", "Suspendre"], ["cancelled", "Annuler"]].map(([s, label]) => <button key={s} onClick={() => act(`missions/${m.id}`, "PATCH", { status: s })}>{label}</button>)}</div>)}
      </>}
      {page === "Réparations" && o.repairs.map((r: Row) => <div className="card" key={r.id}><b>{r.title}</b> · {r.status}<pre>{r.diff}</pre><pre>{r.tests}</pre>
        {isAdmin && r.status === "tested" && <button onClick={() => window.confirm("Approuver ce correctif ?") && act(`repairs/${r.id}/decision`, "POST", { approve: true })}>Approuver</button>}
        {isAdmin && ["proposed", "tested", "failed"].includes(r.status) && <button onClick={() => act(`repairs/${r.id}/decision`, "POST", { approve: false })}>Refuser</button>}</div>)}
      {page === "Journal" && o.events.map((e: Row) => <div className="card" key={e.id}><span className={e.level === "info" ? "" : "error"}>{e.level}</span> · {e.source} · {e.message}</div>)}
      {page === "territoires" && <Territoires token={token} />}
      {isData && page !== "territoires" && <><input placeholder="Rechercher" value={search} onChange={e => setSearch(e.target.value)} />
        {data.configured === false ? <div className="card">{data.error || "Source non configurée (voir README)."}</div> :
          <div className="card"><table><thead><tr>{data.columns.map((c: string) => <th key={c}>{c}</th>)}</tr></thead>
            <tbody>{data.rows.map((r: Row, i: number) => <tr key={i}>{data.columns.map((c: string) => <td key={c}>{String(r[c] ?? "")}</td>)}</tr>)}</tbody></table></div>}</>}
    </main></div>;
}
createRoot(document.getElementById("root")!).render(<App />);
