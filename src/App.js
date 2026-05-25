import { useState, useEffect, useRef } from "react";

// ── Helpers ──────────────────────────────────────────────────────────────────
const MOIS = ["Janvier","Février","Mars","Avril","Mai","Juin","Juillet","Août","Septembre","Octobre","Novembre","Décembre"];
const JOURS = ["Dimanche","Lundi","Mardi","Mercredi","Jeudi","Vendredi","Samedi"];

function today() {
  const d = new Date();
  return `${JOURS[d.getDay()]} ${d.getDate()} ${MOIS[d.getMonth()]} ${d.getFullYear()}`;
}
function monthKey(d = new Date()) { return `${d.getFullYear()}_${d.getMonth()}`; }
function fmt(n) {
  return parseFloat(n).toLocaleString("fr-FR", { style: "currency", currency: "EUR" });
}

const FIXED_DEFAULTS = [
  { id: "pension",     label: "Pension de retraite", icone: "🏦", type: "revenu",  montant: "" },
  { id: "electricite", label: "Électricité / Gaz",   icone: "💡", type: "depense", montant: "" },
  { id: "telephone",   label: "Téléphone",            icone: "📞", type: "depense", montant: "" },
  { id: "eau",         label: "Eau",                  icone: "💧", type: "depense", montant: "" },
];

async function callClaude(messages, system = "") {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "claude-sonnet-4-20250514",
      max_tokens: 1000,
      system,
      messages,
    }),
  });
  const data = await res.json();
  return data.content?.map(b => b.text || "").join("") || "";
}

// ── App ───────────────────────────────────────────────────────────────────────
export default function App() {
  const [screen, setScreen]           = useState("home"); // home | saisie | rapport | parametres
  const [greeting, setGreeting]       = useState("");
  const [greetingLoading, setGreetingLoading] = useState(true);
  const [entries, setEntries]         = useState(() => { try { return JSON.parse(localStorage.getItem("jn_entries") || "[]"); } catch { return []; } });
  const [fixed, setFixed]             = useState(() => { try { return JSON.parse(localStorage.getItem("jn_fixed") || JSON.stringify(FIXED_DEFAULTS)); } catch { return FIXED_DEFAULTS; } });
  const [autoConfirmed, setAutoConfirmed] = useState(() => { try { return JSON.parse(localStorage.getItem("jn_autoconf") || "{}"); } catch { return {}; } });
  const [montant, setMontant]         = useState("");
  const [description, setDescription] = useState("");
  const [typeForce, setTypeForce]     = useState("auto"); // auto | revenu | depense
  const [saving, setSaving]           = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const [rapport, setRapport]         = useState("mensuel");
  const [listening, setListening]     = useState(false);
  const [voiceTarget, setVoiceTarget] = useState(null); // "montant" | "description" | "reponse"
  const [reponseVoix, setReponseVoix] = useState("");
  const [reponding, setReponding]     = useState(false);
  const recognitionRef = useRef(null);

  // persist
  useEffect(() => { localStorage.setItem("jn_entries", JSON.stringify(entries)); }, [entries]);
  useEffect(() => { localStorage.setItem("jn_fixed", JSON.stringify(fixed)); }, [fixed]);
  useEffect(() => { localStorage.setItem("jn_autoconf", JSON.stringify(autoConfirmed)); }, [autoConfirmed]);

  // greeting on mount
  useEffect(() => {
    (async () => {
      setGreetingLoading(true);
      try {
        const g = await callClaude([{ role: "user", content: "Génère le message de bienvenue pour Jeanine maintenant." }],
          `Tu es l'assistant chaleureux et plein de vie de Jeanine, une femme d'origine juive tunisienne. 
Tu parles en français, ton ton est masculin, chaleureux, décontracté, plein d'énergie et de tendresse.
Génère un message de bienvenue court (3-4 phrases max) pour accueillir Jeanine quand elle ouvre son cahier de comptes.
Le message doit être :
- Encourageant et positif
- Parfois une référence subtile à la culture juive tunisienne (les couleurs, la cuisine, un proverbe, le Shabbat, la méditerranée...)
- Parfois une allusion philosophique légère (Camus, Montaigne, un proverbe séfarade...)
- Toujours en lien avec le fait qu'elle prend soin de ses finances
- Très court, chaleureux, jamais moralisateur
Commence directement par le message, sans "Bonjour Jeanine" ni formule froide.`
        );
        setGreeting(g);
        speakText(g);
      } catch {
        setGreeting("Ah Jeanine, quelle belle idée de t'occuper de tes comptes aujourd'hui ! Chaque petit pas compte, comme on dit à Tunis — doucement doucement, on avance !");
      }
      setGreetingLoading(false);
    })();
  }, []);

  function speakText(text) {
    if (!window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    const utt = new SpeechSynthesisUtterance(text);
    utt.lang = "fr-FR";
    utt.rate = 0.92;
    utt.pitch = 0.9;
    // prefer a male voice
    const voices = window.speechSynthesis.getVoices();
    const male = voices.find(v => v.lang.startsWith("fr") && /thomas|nicolas|male|homme/i.test(v.name))
               || voices.find(v => v.lang.startsWith("fr"));
    if (male) utt.voice = male;
    window.speechSynthesis.speak(utt);
  }

  function startListening(target) {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { alert("La reconnaissance vocale n'est pas disponible sur ce navigateur."); return; }
    if (recognitionRef.current) recognitionRef.current.stop();
    const rec = new SR();
    rec.lang = "fr-FR";
    rec.interimResults = false;
    rec.onresult = (e) => {
      const text = e.results[0][0].transcript;
      if (target === "description") setDescription(text);
      if (target === "montant") {
        const num = text.replace(/[^0-9.,]/g, "").replace(",", ".");
        setMontant(num);
      }
      if (target === "reponse") handleReponseVoix(text);
    };
    rec.onend = () => setListening(false);
    rec.start();
    recognitionRef.current = rec;
    setListening(true);
    setVoiceTarget(target);
  }

  async function handleReponseVoix(text) {
    setReponding(true);
    try {
      const rep = await callClaude(
        [{ role: "user", content: `Jeanine répond au message de bienvenue : "${text}". Réponds-lui chaleureusement en 2 phrases max.` }],
        `Tu es l'assistant chaleureux de Jeanine, femme d'origine juive tunisienne. Ton masculin, décontracté, plein de vie. Réponds en français.`
      );
      setReponseVoix(rep);
      speakText(rep);
    } catch { setReponseVoix(""); }
    setReponding(false);
  }

  async function sauvegarder() {
    if (!montant || isNaN(parseFloat(montant))) {
      setConfirmation("❌ Entre un montant valide.");
      setTimeout(() => setConfirmation(""), 3000);
      return;
    }
    setSaving(true);
    let categorie = "Autre";
    let type = typeForce === "auto" ? "depense" : typeForce;
    try {
      const rep = await callClaude(
        [{ role: "user", content: `Description : "${description || "sans description"}". Montant : ${montant}€.` }],
        `À partir d'une description de dépense ou revenu en français, retourne UNIQUEMENT un JSON sans backticks :
{"type":"depense ou revenu","categorie":"Courses|Pharmacie|Transport|Restaurant|Vêtements|Loisirs|Médecin|Factures|Pension|Autre"}
Si la description évoque de la nourriture/supermarché → Courses. Médicaments/pharmacie → Pharmacie. Médecin/docteur → Médecin. Bus/taxi/metro → Transport. Restaurant/café → Restaurant. Electricité/eau/gaz/téléphone → Factures. Retraite/pension → Pension. Aucune description → déduis selon le montant et le contexte.`
      );
      const clean = rep.replace(/```json|```/g, "").trim();
      const parsed = JSON.parse(clean);
      if (typeForce === "auto") type = parsed.type || "depense";
      categorie = parsed.categorie || "Autre";
    } catch {}

    const entry = {
      id: Date.now(),
      montant: parseFloat(montant),
      description: description || "",
      categorie,
      type,
      date: new Date().toISOString(),
    };
    setEntries(p => [...p, entry]);
    setMontant("");
    setDescription("");
    setTypeForce("auto");
    setSaving(false);
    setConfirmation(`✅ ${type === "depense" ? "Dépense" : "Revenu"} enregistré${type === "depense" ? "e" : ""} — ${categorie}`);
    setTimeout(() => setConfirmation(""), 4000);
  }

  function confirmerFixe(id) {
    const f = fixed.find(x => x.id === id);
    if (!f || !f.montant) return;
    const k = `${id}_${monthKey()}`;
    if (autoConfirmed[k]) return;
    setEntries(p => [...p, {
      id: Date.now(), montant: parseFloat(f.montant),
      description: f.label, categorie: f.type === "revenu" ? "Pension" : "Factures",
      type: f.type, date: new Date().toISOString(),
    }]);
    setAutoConfirmed(p => ({ ...p, [k]: true }));
  }

  // Report data
  const now = new Date();
  const filteredEntries = entries.filter(e => {
    const d = new Date(e.date);
    if (rapport === "quotidien") return d.toDateString() === now.toDateString();
    if (rapport === "mensuel")   return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
    if (rapport === "annuel")    return d.getFullYear() === now.getFullYear();
    return true;
  });
  const totalRev  = filteredEntries.filter(e => e.type === "revenu").reduce((s, e) => s + e.montant, 0);
  const totalDep  = filteredEntries.filter(e => e.type === "depense").reduce((s, e) => s + e.montant, 0);
  const solde     = totalRev - totalDep;

  // ── RENDER ────────────────────────────────────────────────────────────────
  return (
    <div style={{ minHeight: "100vh", background: "#f0f6ff", fontFamily: "'Palatino Linotype', Palatino, Georgia, serif" }}>

      {/* ── HOME ── */}
      {screen === "home" && (
        <div style={{ display: "flex", flexDirection: "column", minHeight: "100vh" }}>
          {/* Header */}
          <div style={{
            background: "linear-gradient(135deg, #1a4fa3 0%, #1e6fd9 100%)",
            padding: "32px 20px 28px",
            textAlign: "center",
            position: "relative",
          }}>
            <div style={{ fontSize: 48, marginBottom: 8 }}>📒</div>
            <h1 style={{ margin: 0, fontSize: 30, fontWeight: "900", color: "white", letterSpacing: 1 }}>
              Mes Comptes
            </h1>
            <p style={{ margin: "6px 0 0", fontSize: 15, color: "#b8d4ff" }}>{today()}</p>
            {/* Discreet settings & report */}
            <div style={{ position: "absolute", top: 16, right: 16, display: "flex", gap: 8 }}>
              <button onClick={() => setScreen("rapport")} style={discretBtn}>📊</button>
              <button onClick={() => setScreen("parametres")} style={discretBtn}>⚙️</button>
            </div>
          </div>

          {/* Greeting card */}
          <div style={{ margin: "20px 16px 0", background: "white", borderRadius: 20, padding: 20, boxShadow: "0 4px 24px rgba(26,79,163,0.10)", borderLeft: "5px solid #f97316" }}>
            {greetingLoading ? (
              <div style={{ textAlign: "center", color: "#94a3b8", padding: "12px 0" }}>
                <span style={{ fontSize: 24 }}>💬</span>
                <p style={{ margin: "8px 0 0", fontSize: 15 }}>Un petit mot pour toi...</p>
              </div>
            ) : (
              <>
                <p style={{ margin: 0, fontSize: 17, color: "#1e293b", lineHeight: 1.65, fontStyle: "italic" }}>
                  "{greeting}"
                </p>
                <div style={{ marginTop: 14, display: "flex", gap: 10, alignItems: "center" }}>
                  <button onClick={() => speakText(greeting)} style={{
                    background: "#f97316", border: "none", borderRadius: 10,
                    padding: "10px 16px", color: "white", fontSize: 14, fontWeight: "bold", cursor: "pointer",
                  }}>🔊 Réécouter</button>
                  <button
                    onMouseDown={() => startListening("reponse")}
                    style={{
                      background: listening && voiceTarget === "reponse" ? "#dc2626" : "#1a4fa3",
                      border: "none", borderRadius: 10,
                      padding: "10px 16px", color: "white", fontSize: 14, fontWeight: "bold", cursor: "pointer",
                    }}>
                    {listening && voiceTarget === "reponse" ? "🔴 J'écoute..." : "🎙️ Répondre"}
                  </button>
                </div>
                {reponding && <p style={{ margin: "10px 0 0", fontSize: 14, color: "#64748b" }}>💬 En train de répondre...</p>}
                {reponseVoix && <p style={{ margin: "10px 0 0", fontSize: 15, color: "#1a4fa3", fontStyle: "italic" }}>"{reponseVoix}"</p>}
              </>
            )}
          </div>

          {/* Solde rapide du mois */}
          <div style={{ margin: "16px 16px 0", display: "flex", gap: 10 }}>
            <div style={{ flex: 1, background: "#dcfce7", borderRadius: 14, padding: "14px 12px", textAlign: "center" }}>
              <div style={{ fontSize: 12, color: "#166534", fontWeight: "bold", marginBottom: 4 }}>REVENUS</div>
              <div style={{ fontSize: 20, fontWeight: "900", color: "#15803d" }}>
                +{fmt(entries.filter(e => e.type === "revenu" && new Date(e.date).getMonth() === now.getMonth()).reduce((s, e) => s + e.montant, 0))}
              </div>
            </div>
            <div style={{ flex: 1, background: "#fee2e2", borderRadius: 14, padding: "14px 12px", textAlign: "center" }}>
              <div style={{ fontSize: 12, color: "#991b1b", fontWeight: "bold", marginBottom: 4 }}>DÉPENSES</div>
              <div style={{ fontSize: 20, fontWeight: "900", color: "#dc2626" }}>
                -{fmt(entries.filter(e => e.type === "depense" && new Date(e.date).getMonth() === now.getMonth()).reduce((s, e) => s + e.montant, 0))}
              </div>
            </div>
          </div>

          {/* Main action button */}
          <div style={{ padding: "24px 16px 0", flex: 1 }}>
            <button onClick={() => setScreen("saisie")} style={{
              width: "100%", padding: "22px",
              background: "linear-gradient(135deg, #f97316 0%, #ea580c 100%)",
              color: "white", border: "none", borderRadius: 20,
              fontSize: 22, fontWeight: "900", cursor: "pointer",
              boxShadow: "0 6px 24px rgba(249,115,22,0.4)",
              letterSpacing: 0.5,
            }}>
              ✏️ Noter une dépense ou un revenu
            </button>

            {/* Reminder */}
            <div style={{ marginTop: 16, background: "#fff7ed", borderRadius: 14, padding: "14px 16px", border: "1px solid #fed7aa" }}>
              <p style={{ margin: 0, fontSize: 14, color: "#c2410c" }}>
                ⏰ Pense à noter tes dépenses <strong>matin et soir</strong> — tu reçois un rappel !
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ── SAISIE ── */}
      {screen === "saisie" && (
        <div>
          <div style={headerStyle("saisie")}>
            <button onClick={() => setScreen("home")} style={backBtn}>← Retour</button>
            <h2 style={headerTitle}>✏️ Nouvelle écriture</h2>
          </div>

          <div style={{ padding: 16 }}>
            {/* Type */}
            <div style={{ display: "flex", gap: 10, marginBottom: 18 }}>
              {[["auto","🤖 Auto"],["depense","💸 Dépense"],["revenu","💰 Revenu"]].map(([v, l]) => (
                <button key={v} onClick={() => setTypeForce(v)} style={{
                  flex: 1, padding: "13px 0", borderRadius: 12, border: "2px solid",
                  borderColor: typeForce === v ? "#1a4fa3" : "#e2e8f0",
                  background: typeForce === v ? "#1a4fa3" : "white",
                  color: typeForce === v ? "white" : "#475569",
                  fontSize: 13, fontWeight: "bold", cursor: "pointer",
                  fontFamily: "inherit",
                }}>{l}</button>
              ))}
            </div>

            {/* Montant */}
            <label style={lbl}>Montant (€)</label>
            <div style={{ display: "flex", gap: 8, marginBottom: 16 }}>
              <input
                type="number" inputMode="decimal" placeholder="0,00"
                value={montant} onChange={e => setMontant(e.target.value)}
                style={{ ...inp, flex: 1, marginBottom: 0, fontSize: 28, fontWeight: "900", textAlign: "center" }}
              />
              <button onMouseDown={() => startListening("montant")} style={{
                ...voiceBtn, background: listening && voiceTarget === "montant" ? "#dc2626" : "#1a4fa3",
              }}>🎙️</button>
            </div>

            {/* Description */}
            <label style={lbl}>Description <span style={{ fontWeight: "normal", color: "#94a3b8" }}>(la catégorie sera trouvée automatiquement)</span></label>
            <div style={{ display: "flex", gap: 8, marginBottom: 20 }}>
              <input
                type="text" placeholder="Ex : supermarché, pharmacie, docteur..."
                value={description} onChange={e => setDescription(e.target.value)}
                style={{ ...inp, flex: 1, marginBottom: 0 }}
              />
              <button onMouseDown={() => startListening("description")} style={{
                ...voiceBtn, background: listening && voiceTarget === "description" ? "#dc2626" : "#1a4fa3",
              }}>🎙️</button>
            </div>

            {listening && (
              <div style={{ textAlign: "center", color: "#dc2626", fontSize: 15, marginBottom: 12, fontWeight: "bold" }}>
                🔴 J'écoute... parle maintenant
              </div>
            )}

            <button onClick={sauvegarder} disabled={saving} style={{
              width: "100%", padding: "18px",
              background: saving ? "#94a3b8" : "linear-gradient(135deg, #1a4fa3, #1e6fd9)",
              color: "white", border: "none", borderRadius: 16,
              fontSize: 20, fontWeight: "900", cursor: saving ? "default" : "pointer",
              fontFamily: "inherit", boxShadow: saving ? "none" : "0 4px 20px rgba(26,79,163,0.3)",
            }}>
              {saving ? "⏳ Catégorisation..." : "✅ Enregistrer"}
            </button>

            {confirmation && (
              <div style={{
                marginTop: 14, padding: 14, borderRadius: 12, textAlign: "center",
                background: confirmation.startsWith("✅") ? "#dcfce7" : "#fee2e2",
                color: confirmation.startsWith("✅") ? "#15803d" : "#dc2626",
                fontSize: 16, fontWeight: "bold",
              }}>{confirmation}</div>
            )}

            {/* Dernières écritures */}
            <h3 style={{ margin: "24px 0 12px", fontSize: 17, color: "#1a4fa3" }}>📋 Dernières écritures</h3>
            {[...entries].reverse().slice(0, 6).map(e => (
              <div key={e.id} style={{
                background: "white", borderRadius: 12, padding: "12px 14px", marginBottom: 8,
                display: "flex", justifyContent: "space-between", alignItems: "center",
                boxShadow: "0 2px 8px rgba(0,0,0,0.06)",
                borderLeft: `4px solid ${e.type === "depense" ? "#f97316" : "#22c55e"}`,
              }}>
                <div>
                  <div style={{ fontWeight: "bold", fontSize: 16, color: e.type === "depense" ? "#dc2626" : "#15803d" }}>
                    {e.type === "depense" ? "−" : "+"}{fmt(e.montant)}
                  </div>
                  <div style={{ fontSize: 13, color: "#64748b" }}>{e.categorie}{e.description ? ` — ${e.description}` : ""}</div>
                </div>
                <button onClick={() => setEntries(p => p.filter(x => x.id !== e.id))} style={{
                  background: "none", border: "1px solid #e2e8f0", borderRadius: 8,
                  padding: "6px 10px", cursor: "pointer", color: "#94a3b8", fontSize: 13,
                }}>🗑</button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── RAPPORT ── */}
      {screen === "rapport" && (
        <div>
          <div style={headerStyle("rapport")}>
            <button onClick={() => setScreen("home")} style={backBtn}>← Retour</button>
            <h2 style={headerTitle}>📊 Rapport</h2>
          </div>
          <div style={{ padding: 16 }}>
            {/* Period picker */}
            <div style={{ display: "flex", gap: 8, marginBottom: 20 }}>
              {[["quotidien","Aujourd'hui"],["mensuel","Ce mois"],["annuel","Cette année"]].map(([v, l]) => (
                <button key={v} onClick={() => setRapport(v)} style={{
                  flex: 1, padding: "12px 0", borderRadius: 10, border: "2px solid",
                  borderColor: rapport === v ? "#f97316" : "#e2e8f0",
                  background: rapport === v ? "#f97316" : "white",
                  color: rapport === v ? "white" : "#475569",
                  fontSize: 13, fontWeight: "bold", cursor: "pointer", fontFamily: "inherit",
                }}>{l}</button>
              ))}
            </div>

            <div style={{ display: "flex", gap: 10, marginBottom: 16 }}>
              <div style={{ flex: 1, background: "#dcfce7", borderRadius: 14, padding: 14, textAlign: "center" }}>
                <div style={{ fontSize: 12, color: "#166534", fontWeight: "bold" }}>REVENUS</div>
                <div style={{ fontSize: 24, fontWeight: "900", color: "#15803d" }}>+{fmt(totalRev)}</div>
              </div>
              <div style={{ flex: 1, background: "#fee2e2", borderRadius: 14, padding: 14, textAlign: "center" }}>
                <div style={{ fontSize: 12, color: "#991b1b", fontWeight: "bold" }}>DÉPENSES</div>
                <div style={{ fontSize: 24, fontWeight: "900", color: "#dc2626" }}>-{fmt(totalDep)}</div>
              </div>
            </div>

            <div style={{
              background: solde >= 0 ? "#dcfce7" : "#fee2e2",
              borderRadius: 16, padding: "18px", textAlign: "center", marginBottom: 20,
              border: `2px solid ${solde >= 0 ? "#86efac" : "#fca5a5"}`,
            }}>
              <div style={{ fontSize: 14, color: "#475569", marginBottom: 6 }}>💰 Solde de la période</div>
              <div style={{ fontSize: 38, fontWeight: "900", color: solde >= 0 ? "#15803d" : "#dc2626" }}>
                {solde >= 0 ? "+" : ""}{fmt(solde)}
              </div>
              <div style={{ fontSize: 14, marginTop: 6, color: "#64748b" }}>
                {solde >= 0 ? "✨ Bien joué Jeanine !" : "⚠️ Les dépenses dépassent les revenus"}
              </div>
            </div>

            {/* Cat breakdown */}
            {["Courses","Pharmacie","Transport","Restaurant","Factures","Médecin","Autre","Pension"].map(cat => {
              const total = filteredEntries.filter(e => e.categorie === cat).reduce((s, e) => s + e.montant, 0);
              if (!total) return null;
              const type = filteredEntries.find(e => e.categorie === cat)?.type;
              const pct = (type === "depense" ? totalDep : totalRev) > 0
                ? Math.round((total / (type === "depense" ? totalDep : totalRev)) * 100) : 0;
              return (
                <div key={cat} style={{ marginBottom: 14 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 15, marginBottom: 5 }}>
                    <span style={{ color: "#1e293b", fontWeight: "bold" }}>{cat}</span>
                    <span style={{ color: type === "depense" ? "#dc2626" : "#15803d", fontWeight: "bold" }}>{fmt(total)}</span>
                  </div>
                  <div style={{ background: "#e2e8f0", borderRadius: 6, height: 10 }}>
                    <div style={{ width: `${pct}%`, background: type === "depense" ? "#f97316" : "#22c55e", borderRadius: 6, height: 10 }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── PARAMÈTRES ── */}
      {screen === "parametres" && (
        <div>
          <div style={headerStyle("parametres")}>
            <button onClick={() => setScreen("home")} style={backBtn}>← Retour</button>
            <h2 style={headerTitle}>⚙️ Paramètres</h2>
          </div>
          <div style={{ padding: 16 }}>
            <p style={{ fontSize: 14, color: "#64748b", marginBottom: 16 }}>
              Ces montants sont fixes chaque mois. Confirmez-les en début de mois.
            </p>
            {fixed.map((f, i) => {
              const k = `${f.id}_${monthKey()}`;
              const confirmed = autoConfirmed[k];
              return (
                <div key={f.id} style={{
                  background: confirmed ? "#f0fdf4" : "white", borderRadius: 14, padding: 16, marginBottom: 12,
                  border: `2px solid ${confirmed ? "#86efac" : "#e2e8f0"}`,
                  boxShadow: "0 2px 8px rgba(0,0,0,0.05)",
                }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
                    <span style={{ fontSize: 28 }}>{f.icone}</span>
                    <div>
                      <div style={{ fontWeight: "bold", fontSize: 16, color: "#1e293b" }}>{f.label}</div>
                      <div style={{ fontSize: 12, color: f.type === "revenu" ? "#15803d" : "#dc2626" }}>
                        {f.type === "revenu" ? "Revenu fixe" : "Dépense fixe"}
                      </div>
                    </div>
                    {confirmed && <span style={{ marginLeft: "auto", fontSize: 20 }}>✅</span>}
                  </div>
                  <div style={{ display: "flex", gap: 8 }}>
                    <input
                      type="number" inputMode="decimal" placeholder="Montant en €"
                      value={f.montant}
                      onChange={e => setFixed(p => p.map((x, j) => j === i ? { ...x, montant: e.target.value } : x))}
                      style={{ ...inp, flex: 1, marginBottom: 0 }}
                    />
                    {!confirmed && f.montant && (
                      <button onClick={() => confirmerFixe(f.id)} style={{
                        background: "#15803d", color: "white", border: "none",
                        borderRadius: 10, padding: "12px 14px", cursor: "pointer", fontSize: 14, fontWeight: "bold",
                      }}>✓</button>
                    )}
                  </div>
                  {confirmed && <p style={{ margin: "8px 0 0", fontSize: 13, color: "#15803d" }}>Enregistré ce mois ✓</p>}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

// ── Shared styles ─────────────────────────────────────────────────────────────
const discretBtn = {
  background: "rgba(255,255,255,0.15)", border: "none", borderRadius: 10,
  width: 38, height: 38, fontSize: 18, cursor: "pointer", color: "white",
};
const backBtn = {
  background: "none", border: "none", color: "white", fontSize: 15,
  cursor: "pointer", fontFamily: "inherit", fontWeight: "bold", padding: 0,
};
const headerTitle = {
  margin: 0, fontSize: 20, color: "white", fontWeight: "900",
};
function headerStyle() {
  return {
    background: "linear-gradient(135deg, #1a4fa3 0%, #1e6fd9 100%)",
    padding: "20px 16px", display: "flex", alignItems: "center", gap: 14,
    boxShadow: "0 4px 16px rgba(26,79,163,0.2)",
  };
}
const lbl = {
  display: "block", fontSize: 15, color: "#475569", fontWeight: "bold", marginBottom: 8,
};
const inp = {
  width: "100%", padding: "14px 16px", borderRadius: 12,
  border: "2px solid #e2e8f0", fontSize: 17,
  fontFamily: "'Palatino Linotype', Palatino, Georgia, serif",
  marginBottom: 16, boxSizing: "border-box",
  background: "#f8fafc", color: "#1e293b",
};
const voiceBtn = {
  padding: "14px 16px", borderRadius: 12, border: "none",
  color: "white", fontSize: 20, cursor: "pointer", flexShrink: 0,
};
