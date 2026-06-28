import { useState, useRef } from "react";

// ─── Storage ───────────────────────────────────────────────────────────────
const SESSIONS_KEY     = "calisthenics-sessions-v1";
const WEIGHINS_KEY     = "calisthenics-weighins-v1";
const MEASUREMENTS_KEY = "calisthenics-measurements-v1";

function useStorage(key, initial) {
  const [value, setValue] = useState(() => {
    try {
      const item = localStorage.getItem(key);
      return item ? JSON.parse(item) : initial;
    } catch {
      return initial;
    }
  });

  const set = (newVal) => {
    const resolved = typeof newVal === "function" ? newVal(value) : newVal;
    setValue(resolved);
    try { localStorage.setItem(key, JSON.stringify(resolved)); } catch {}
  };

  return [value, set];
}

// ─── Program ───────────────────────────────────────────────────────────────
const SCHEDULE = [
  { label: "M",  type: "Push" },
  { label: "T",  type: "Pull" },
  { label: "W",  type: "Legs" },
  { label: "Th", type: "Cond" },
  { label: "F",  type: "Push" },
  { label: "Sa", type: "Pull" },
  { label: "Su", type: "Rest" },
];

const PROGRAM = {
  Push: {
    subtitle: "Chest · Shoulders · Triceps",
    accent: "text-orange-400",
    exercises: [
      { name: "Dips",            prescription: "4 × max",      cue: "Add weight when you hit 15 clean reps.",                    progressions: ["Bench Dip", "Parallel Bar Dip", "Weighted Dip", "Ring Dip"] },
      { name: "Push-ups",        prescription: "4 × max",      cue: "Floor ≥ 12 for 2 sessions in a row → advance variation.",   progressions: ["Standard", "Wide", "Decline", "Archer", "Pike", "Diamond", "Pseudo Planche", "One-arm Negative"] },
      { name: "Pike Push-up",    prescription: "3 × 10–12",    cue: "Shoulder isolation — elbows track back, not flared.",       progressions: ["Standard Pike", "Elevated Pike", "Decline Pike", "Wall HSPU"] },
      { name: "Diamond Push-up", prescription: "3 × 10–15",    cue: "Tricep isolation — hands form a diamond under chest.",      progressions: ["Knee Diamond", "Standard Diamond", "Decline Diamond"] },
    ],
  },
  Pull: {
    subtitle: "Back · Biceps",
    accent: "text-sky-400",
    exercises: [
      { name: "Pull-ups",  prescription: "5 × submaximal", cue: "Never go to failure. GTG daily at home bar.",            progressions: ["Negative", "Band Assisted", "Full Pull-up", "Chin-up Mix", "Weighted", "Archer", "One-arm Negative"] },
      { name: "Rows",      prescription: "4 × 10–12",     cue: "Body stays rigid. Pull chest to bar, not face.",          progressions: ["Australian Row", "Inverted Row", "Feet-Elevated Row", "Archer Row", "Ring Row"] },
      { name: "Chin-ups",  prescription: "3 × max",       cue: "Underhand grip — higher bicep recruitment than pull-up.", progressions: ["Negative", "Band Assisted", "Full Chin-up", "Weighted", "One-arm Negative"] },
      { name: "Dead Hang", prescription: "3 × max hold",  cue: "Full passive hang. Shoulder health + grip. Log seconds.", progressions: ["15 sec", "30 sec", "45 sec", "60 sec", "Weighted Hang"] },
    ],
  },
  Legs: {
    subtitle: "Quads · Glutes · Hamstrings · Core",
    accent: "text-violet-400",
    exercises: [
      { name: "Goblet Squat",          prescription: "4 × 8–10",    cue: "Only weighted anchor. Do not skip lower body.",          progressions: ["Light Goblet", "Heavy Goblet", "Front Squat", "Barbell Back Squat"] },
      { name: "Bulgarian Split Squat", prescription: "3 × 10 / leg", cue: "Rear foot elevated. Front knee tracks toe.",            progressions: ["Bodyweight", "Weighted", "Deficit BW", "Weighted Deficit"] },
      { name: "Hip Thrust",            prescription: "4 × 15",      cue: "Full extension at top. 1 sec squeeze.",                 progressions: ["Bodyweight", "Weighted", "Single-leg BW", "Single-leg Weighted"] },
      { name: "Plank",                 prescription: "3 × max hold", cue: "Advance when 60 sec feels easy. Log seconds.",         progressions: ["Standard", "RKC Plank", "Ab Wheel (knees)", "Ab Wheel (standing)"] },
    ],
  },
  Cond: {
    subtitle: "Fat Loss + Active Recovery",
    accent: "text-teal-400",
    exercises: [
      { name: "Incline Walk",  prescription: "20–30 min", cue: "Zone 2 — you should be able to hold a conversation.",       progressions: ["10% / 3.0 mph", "12% / 3.2 mph", "15% / 3.5 mph", "15% / 3.8 mph"] },
      { name: "HIIT Circuit",  prescription: "15 min",    cue: "Substitute for incline walk — not in addition to it.",      progressions: ["3 rounds · 30s on / 30s off", "4 rounds · 40s on / 20s off", "5 rounds · 45s on / 15s off"] },
    ],
  },
  Rest: {
    subtitle: "Recovery",
    accent: "text-zinc-500",
    exercises: [],
  },
};

const EX_PROGRESSIONS = {};
Object.values(PROGRAM).forEach((day) =>
  day.exercises.forEach((ex) => { EX_PROGRESSIONS[ex.name] = ex.progressions; })
);

const ALL_EX_NAMES = Object.values(PROGRAM)
  .flatMap((d) => d.exercises)
  .map((e) => e.name)
  .filter((n, i, arr) => arr.indexOf(n) === i);

const STRENGTH_NAMES = ALL_EX_NAMES.filter(
  (n) => !["Incline Walk", "HIIT Circuit"].includes(n)
);

// ─── Helpers ───────────────────────────────────────────────────────────────
const todayStr = () => new Date().toISOString().split("T")[0];

const todayDayIdx = () => {
  const d = new Date().getDay();
  return d === 0 ? 6 : d - 1;
};

function getStatus(sessions, exercise) {
  const relevant = [...sessions]
    .filter((s) => s.exercise === exercise)
    .sort((a, b) => new Date(b.date) - new Date(a.date))
    .slice(0, 2);
  if (!relevant.length) return "none";
  const check = (s) => {
    const v = s.sets.filter((r) => r !== null && r !== "").map(Number);
    return v.length > 0 && v[0] >= 15 && v[v.length - 1] >= 12;
  };
  if (relevant.length >= 2 && relevant.every(check)) return "advance";
  if (relevant.some(check)) return "close";
  return "building";
}

function getLastVariation(sessions, exercise) {
  return sessions.find((s) => s.exercise === exercise)?.variation ?? null;
}

const SC = {
  advance:  { text: "text-emerald-400", border: "border-emerald-800", dot: "bg-emerald-400", label: "ADVANCE"  },
  close:    { text: "text-amber-400",   border: "border-amber-800",   dot: "bg-amber-400",   label: "ALMOST"   },
  building: { text: "text-zinc-500",    border: "border-zinc-800",    dot: "bg-zinc-600",    label: "BUILDING" },
  none:     { text: "text-zinc-700",    border: "border-zinc-800",    dot: "bg-zinc-800",    label: "—"        },
};

// ─── Helper components (avoids IIFE-in-JSX transpiler issues) ─────────────
function LastSessionCard({ sessions, exercise }) {
  const last = sessions.find((s) => s.exercise === exercise);
  if (!last) return null;
  return (
    <div className="border border-zinc-800 rounded p-3">
      <div className="text-[9px] text-zinc-600 tracking-widest uppercase mb-1">Last {exercise}</div>
      <div className="text-[11px] text-zinc-500 mb-2">{last.variation} · {last.date}</div>
      <div className="flex gap-4">
        {last.sets.map((r, i) => r !== null ? (
          <div key={i} className="text-center">
            <div className="text-[10px] text-zinc-600">S{i + 1}</div>
            <div className={`text-sm font-bold ${r >= 15 ? "text-emerald-400" : r >= 12 ? "text-amber-400" : "text-white"}`}>{r}</div>
          </div>
        ) : null)}
      </div>
    </div>
  );
}

function SetRow({ r, i }) {
  if (r === null) return null;
  return (
    <div className="text-center">
      <div className="text-[10px] text-zinc-600">S{i + 1}</div>
      <div className={`text-sm font-bold ${r >= 15 ? "text-emerald-400" : r >= 12 ? "text-amber-400" : "text-white"}`}>{r}</div>
    </div>
  );
}

// ─── App ───────────────────────────────────────────────────────────────────
export default function App() {
  const [sessions,     setSessions]     = useStorage(SESSIONS_KEY,     []);
  const [weighins,     setWeighins]     = useStorage(WEIGHINS_KEY,     []);
  const [measurements, setMeasurements] = useStorage(MEASUREMENTS_KEY, []);

  const [tab,         setTab]         = useState("program");
  const [flash,       setFlash]       = useState(false);
  const [selectedDay, setSelectedDay] = useState(todayDayIdx());
  const [expandedEx,  setExpandedEx]  = useState(null);

  const [form, setForm] = useState({
    date: todayStr(), exercise: "Pull-ups",
    variation: "Full Pull-up", sets: ["", "", "", ""], notes: "",
  });
  const [wForm, setWForm] = useState({ date: todayStr(), weight: "" });
  const [mForm, setMForm] = useState({
    date: todayStr(), chest: "", waist: "", hips: "", arm: "", thigh: "",
  });

  // null = idle | { preview } = file loaded | { error } = parse failed
  const [importState, setImportState] = useState(null);
  const fileInputRef = useRef(null);

  const showFlash = () => { setFlash(true); setTimeout(() => setFlash(false), 1400); };

  function quickLog(exName, variation) {
    setForm((p) => ({ ...p, exercise: exName, variation: variation ?? EX_PROGRESSIONS[exName]?.[0] ?? "" }));
    setExpandedEx(null);
    setTab("log");
  }

  function logSession() {
    const sets = form.sets.map((s) => (s === "" ? null : Number(s)));
    if (sets.every((s) => s === null)) return;
    const entry = { id: Date.now(), date: form.date, exercise: form.exercise, variation: form.variation, sets, notes: form.notes };
    setSessions((prev) => [entry, ...prev]);
    setForm((p) => ({ ...p, sets: ["", "", "", ""], notes: "" }));
    showFlash();
  }

  function logWeighin() {
    if (!wForm.weight) return;
    setWeighins((prev) => [{ ...wForm }, ...prev]);
    setWForm((p) => ({ ...p, weight: "" }));
    showFlash();
  }

  function logMeasurements() {
    if (!["chest","waist","hips","arm","thigh"].some((f) => mForm[f])) return;
    setMeasurements((prev) => [{ ...mForm }, ...prev]);
    setMForm({ date: todayStr(), chest: "", waist: "", hips: "", arm: "", thigh: "" });
    showFlash();
  }

  // ─── Import / Export ─────────────────────────────────────────────────────

  async function exportData() {
    const payload = {
      version: "1",
      exported: new Date().toISOString(),
      sessions,
      weighins,
      measurements,
    };
    const json     = JSON.stringify(payload, null, 2);
    const blob     = new Blob([json], { type: "application/json" });
    const filename = `training-log-${todayStr()}.json`;

    // iOS Safari: use Web Share API so the native share sheet opens
    if (navigator.share) {
      try {
        const file = new File([blob], filename, { type: "application/json" });
        if (navigator.canShare?.({ files: [file] })) {
          await navigator.share({ files: [file], title: "Training Log Export" });
          return;
        }
      } catch {}
    }

    // All other browsers: standard anchor download
    const url = URL.createObjectURL(blob);
    const a   = document.createElement("a");
    a.href     = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function handleFileSelect(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = ""; // reset so the same file can be re-selected later

    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const data = JSON.parse(ev.target.result);
        if (
          !Array.isArray(data.sessions) ||
          !Array.isArray(data.weighins) ||
          !Array.isArray(data.measurements)
        ) {
          setImportState({ error: "Invalid file — must be a Training Log export." });
          return;
        }
        setImportState({
          data,
          preview: {
            sessions:     data.sessions.length,
            weighins:     data.weighins.length,
            measurements: data.measurements.length,
            exported:     data.exported ?? null,
          },
        });
      } catch {
        setImportState({ error: "Could not parse file. Make sure it's a valid .json export." });
      }
    };
    reader.readAsText(file);
  }

  function handleImport(mode) {
    const { data } = importState;
    const byDate   = (a, b) => new Date(b.date) - new Date(a.date);

    if (mode === "replace") {
      setSessions(data.sessions);
      setWeighins(data.weighins);
      setMeasurements(data.measurements);
    } else {
      // Merge: deduplicate sessions by id, weigh-ins and measurements by date
      setSessions((prev) => {
        const seen = new Set(prev.map((s) => s.id));
        return [...prev, ...data.sessions.filter((s) => !seen.has(s.id))].sort(byDate);
      });
      setWeighins((prev) => {
        const seen = new Set(prev.map((w) => w.date));
        return [...prev, ...data.weighins.filter((w) => !seen.has(w.date))].sort(byDate);
      });
      setMeasurements((prev) => {
        const seen = new Set(prev.map((m) => m.date));
        return [...prev, ...data.measurements.filter((m) => !seen.has(m.date))].sort(byDate);
      });
    }

    setImportState(null);
    showFlash();
  }

  function deleteSession(id) {
    setSessions((prev) => prev.filter((s) => s.id !== id));
  }

  const lastWeighin  = weighins[0];
  const firstWeighin = weighins[weighins.length - 1];
  const todayIdx     = todayDayIdx();
  const dayType      = SCHEDULE[selectedDay]?.type ?? "Rest";
  const currentDay   = PROGRAM[dayType] ?? PROGRAM.Rest;

  const TABS = [
    ["program", "PROGRAM"],
    ["log",     "LOG"    ],
    ["history", "HIST"   ],
    ["body",    "BODY"   ],
    ["status",  "STATUS" ],
  ];

  return (
    <div className="bg-zinc-950 text-white min-h-screen font-mono max-w-md mx-auto pb-12 safe-bottom">

      {/* Header */}
      <div className="px-5 pt-6 pb-4 border-b border-zinc-800 flex justify-between items-end safe-top">
        <div>
          <div className="text-[9px] tracking-[0.22em] text-zinc-600 uppercase mb-0.5">Jordan</div>
          <h1 className="text-base font-bold tracking-tight leading-none">TRAINING LOG</h1>
          <div className="text-[9px] text-zinc-600 mt-1">Calisthenics Foundation</div>
        </div>
        <div className="text-right">
          {lastWeighin ? (
            <>
              <div className="text-2xl font-bold leading-none">{lastWeighin.weight}</div>
              <div className="text-[9px] text-zinc-500 mt-0.5">lbs · {lastWeighin.date}</div>
              {firstWeighin && firstWeighin.date !== lastWeighin.date && (
                <div className="text-[9px] text-emerald-400 mt-0.5">
                  −{(Number(firstWeighin.weight) - Number(lastWeighin.weight)).toFixed(1)} lbs total
                </div>
              )}
            </>
          ) : (
            <div className="text-[10px] text-zinc-700">no weigh-in</div>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-zinc-800">
        {TABS.map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)}
            className={`flex-1 py-2.5 text-[9px] tracking-[0.12em] font-bold whitespace-nowrap transition-colors
              ${tab === k ? "text-white border-b-2 border-white" : "text-zinc-600"}`}>
            {l}
          </button>
        ))}
      </div>

      {flash && (
        <div className="text-center text-[10px] text-emerald-400 tracking-widest py-2 bg-zinc-900">
          SAVED ✓
        </div>
      )}

      <div className="p-4 space-y-4">

        {/* PROGRAM */}
        {tab === "program" && (
          <div className="space-y-4">
            <div className="grid grid-cols-7 gap-1">
              {SCHEDULE.map((d, i) => {
                const isToday    = i === todayIdx;
                const isSelected = i === selectedDay;
                return (
                  <button key={i} onClick={() => setSelectedDay(i)}
                    className={`relative text-center py-2 rounded transition-all
                      ${isSelected ? "bg-white text-black" : "text-zinc-500"}`}>
                    <div className="text-[10px] font-bold">{d.label}</div>
                    <div className={`text-[8px] mt-0.5 ${isSelected ? "text-zinc-600" : "text-zinc-700"}`}>
                      {d.type.slice(0, 4).toUpperCase()}
                    </div>
                    {isToday && (
                      <div className={`absolute bottom-0.5 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full
                        ${isSelected ? "bg-emerald-500" : "bg-emerald-400"}`} />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="border-b border-zinc-800 pb-3">
              <div className={`text-xs font-bold tracking-widest uppercase ${currentDay.accent}`}>
                {dayType === "Cond" ? "CONDITIONING" : dayType.toUpperCase()}
              </div>
              <div className="text-[11px] text-zinc-500 mt-0.5">{currentDay.subtitle}</div>
            </div>

            {dayType === "Rest" && (
              <div className="text-center py-10 space-y-2">
                <div className="text-zinc-600 text-sm">Rest day.</div>
                <div className="text-zinc-700 text-xs">Eat your protein. Sleep. Let it grow.</div>
              </div>
            )}

            {currentDay.exercises.map((ex) => {
              const status     = getStatus(sessions, ex.name);
              const sc         = SC[status];
              const lastVar    = getLastVariation(sessions, ex.name);
              const currentVar = lastVar ?? ex.progressions[0];
              const currentIdx = ex.progressions.indexOf(currentVar);
              const nextVar    = status === "advance" && currentIdx < ex.progressions.length - 1
                ? ex.progressions[currentIdx + 1] : null;
              const isExpanded = expandedEx === ex.name;

              return (
                <div key={ex.name} className={`border ${sc.border} rounded overflow-hidden`}>
                  <button
                    onClick={() => setExpandedEx(isExpanded ? null : ex.name)}
                    className="w-full text-left p-3 flex justify-between items-start gap-2">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-sm">{ex.name}</span>
                        <span className="text-[10px] text-zinc-600">{ex.prescription}</span>
                      </div>
                      <div className="text-[10px] text-zinc-500 mt-0.5 leading-snug">{ex.cue}</div>
                      <div className="mt-1.5">
                        <span className="text-[9px] bg-zinc-800 text-zinc-300 px-2 py-0.5 rounded">
                          {currentVar}
                        </span>
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1.5 shrink-0 pt-0.5">
                      <div className={`flex items-center gap-1 text-[9px] font-bold tracking-widest ${sc.text}`}>
                        <div className={`w-1.5 h-1.5 rounded-full ${sc.dot}`} />
                        {sc.label}
                      </div>
                      <div className="text-zinc-700 text-[9px]">{isExpanded ? "▲" : "▼"}</div>
                    </div>
                  </button>

                  {isExpanded && (
                    <div className="border-t border-zinc-800 bg-zinc-900/40 p-3 space-y-1">
                      <div className="text-[9px] text-zinc-600 uppercase tracking-widest mb-2">Progression Ladder</div>
                      {ex.progressions.map((variant, vi) => {
                        const isCurrent = vi === currentIdx;
                        const isPast    = vi < currentIdx;
                        const isNext    = nextVar === variant;
                        return (
                          <div key={vi}
                            className={`flex items-center gap-3 px-2 py-1.5 rounded ${isCurrent ? "bg-zinc-800" : ""}`}>
                            <div className={`w-5 h-5 rounded-full flex items-center justify-center text-[9px] font-bold flex-shrink-0
                              ${isCurrent ? "bg-white text-black" : isPast ? "bg-zinc-700 text-zinc-400" : "border border-zinc-700 text-zinc-600"}`}>
                              {isPast ? "✓" : vi + 1}
                            </div>
                            <div className={`text-xs flex-1
                              ${isCurrent ? "text-white font-bold" : isPast ? "text-zinc-600 line-through" : isNext ? "text-emerald-400" : "text-zinc-600"}`}>
                              {variant}
                            </div>
                            {isCurrent && <span className="text-[8px] text-zinc-500 tracking-wide">NOW</span>}
                            {isNext    && <span className="text-[8px] text-emerald-400 tracking-wide">NEXT</span>}
                          </div>
                        );
                      })}
                      {nextVar && (
                        <div className="mt-2 text-[10px] text-emerald-400 border border-emerald-900 rounded px-2 py-1.5">
                          Ready to advance → <span className="font-bold">{nextVar}</span>
                        </div>
                      )}
                      <button
                        onClick={() => quickLog(ex.name, currentVar)}
                        className="w-full mt-2 py-2 bg-zinc-800 hover:bg-zinc-700 rounded text-[10px] font-bold tracking-widest text-zinc-300 transition-colors">
                        → LOG THIS EXERCISE
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* LOG */}
        {tab === "log" && (
          <div className="space-y-4">
            <Field label="Date">
              <input type="date" value={form.date}
                onChange={(e) => setForm((p) => ({ ...p, date: e.target.value }))}
                className="input" />
            </Field>

            <Field label="Exercise">
              <select value={form.exercise}
                onChange={(e) => {
                  const ex = e.target.value;
                  const lastVar = getLastVariation(sessions, ex);
                  setForm((p) => ({ ...p, exercise: ex, variation: lastVar ?? EX_PROGRESSIONS[ex]?.[0] ?? "" }));
                }}
                className="input">
                {Object.entries(PROGRAM).filter(([k]) => k !== "Rest").map(([type, day]) => (
                  <optgroup key={type} label={type === "Cond" ? "Conditioning" : type}>
                    {day.exercises.map((ex) => (
                      <option key={ex.name} value={ex.name}>{ex.name}</option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </Field>

            <Field label="Variation">
              <select value={form.variation}
                onChange={(e) => setForm((p) => ({ ...p, variation: e.target.value }))}
                className="input">
                {(EX_PROGRESSIONS[form.exercise] ?? []).map((v) => (
                  <option key={v} value={v}>{v}</option>
                ))}
              </select>
            </Field>

            <Field label="Reps Per Set">
              <div className="grid grid-cols-4 gap-2">
                {form.sets.map((val, i) => (
                  <div key={i} className="text-center">
                    <div className="text-[10px] text-zinc-600 mb-1">S{i + 1}</div>
                    <input type="number" inputMode="numeric" value={val} placeholder="—"
                      onChange={(e) => {
                        const updated = [...form.sets];
                        updated[i] = e.target.value;
                        setForm((p) => ({ ...p, sets: updated }));
                      }}
                      className="input text-center text-base px-0" />
                  </div>
                ))}
              </div>
            </Field>

            <Field label="Notes (optional)">
              <input type="text" value={form.notes} placeholder="form cues, how it felt…"
                onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
                className="input" />
            </Field>

            <button onClick={logSession}
              className="w-full bg-white text-black font-bold py-3 rounded-sm tracking-[0.15em] text-sm">
              LOG SESSION
            </button>

            <LastSessionCard sessions={sessions} exercise={form.exercise} />
          </div>
        )}

        {/* HISTORY */}
        {tab === "history" && (
          <div className="space-y-3">
            {sessions.length === 0 && <Empty msg="No sessions logged yet." />}
            {sessions.map((s) => (
              <div key={s.id} className="border border-zinc-800 rounded p-3 space-y-2">
                <div className="flex justify-between items-start">
                  <div>
                    <div className="font-bold text-sm">{s.exercise}</div>
                    <div className="text-[11px] text-zinc-500">{s.variation}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] text-zinc-600">{s.date}</span>
                    <button onClick={() => deleteSession(s.id)} className="text-zinc-700 text-xs">✕</button>
                  </div>
                </div>
                <div className="flex gap-4">
                  {s.sets.map((r, i) => <SetRow key={i} r={r} i={i} />)}
                </div>
                {s.notes && <div className="text-[11px] text-zinc-500 italic">{s.notes}</div>}
              </div>
            ))}
          </div>
        )}

        {/* BODY */}
        {tab === "body" && (
          <div className="space-y-8">
            <section>
              <SLabel>Weekly Weigh-In</SLabel>
              <div className="flex gap-2 mt-2">
                <input type="date" value={wForm.date}
                  onChange={(e) => setWForm((p) => ({ ...p, date: e.target.value }))}
                  className="input flex-1" style={{width: 'auto'}} />
                <input type="number" inputMode="decimal" value={wForm.weight} placeholder="lbs"
                  onChange={(e) => setWForm((p) => ({ ...p, weight: e.target.value }))}
                  className="input text-center" style={{width: '5rem'}} />
                <button onClick={logWeighin}
                  className="bg-white text-black font-bold px-4 rounded-sm text-sm shrink-0">+</button>
              </div>
              <div className="mt-3 space-y-1.5">
                {weighins.length === 0 && <Empty msg="No weigh-ins yet." />}
                {weighins.slice(0, 12).map((w, i) => (
                  <div key={i} className="flex justify-between text-sm border-b border-zinc-900 pb-1.5">
                    <span className="text-zinc-400">{w.date}</span>
                    <span className="font-bold">{w.weight} <span className="text-zinc-600 font-normal text-xs">lbs</span></span>
                  </div>
                ))}
              </div>
            </section>

            <section>
              <SLabel>Monthly Measurements (inches)</SLabel>
              <div className="grid grid-cols-2 gap-2 mt-2">
                {["chest","waist","hips","arm","thigh"].map((f) => (
                  <div key={f}>
                    <div className="text-[10px] text-zinc-600 uppercase tracking-widest mb-1">{f}</div>
                    <input type="number" inputMode="decimal" value={mForm[f]} placeholder="—"
                      onChange={(e) => setMForm((p) => ({ ...p, [f]: e.target.value }))}
                      className="input text-center" />
                  </div>
                ))}
              </div>
              <button onClick={logMeasurements}
                className="w-full mt-3 bg-white text-black font-bold py-2.5 rounded-sm tracking-[0.15em] text-xs">
                SAVE MEASUREMENTS
              </button>
              <div className="mt-4 space-y-3">
                {measurements.length === 0 && <Empty msg="No measurements logged yet." />}
                {measurements.map((m, i) => {
                  const prev = measurements[i + 1];
                  return (
                    <div key={i} className="border border-zinc-800 rounded p-3">
                      <div className="text-[10px] text-zinc-500 mb-2">{m.date}</div>
                      <div className="grid grid-cols-5 gap-1 text-center">
                        {["chest","waist","hips","arm","thigh"].map((f) => (
                          <div key={f}>
                            <div className="text-[9px] text-zinc-600 uppercase">{f.slice(0,3)}</div>
                            <div className="text-sm font-bold mt-0.5">{m[f] || "—"}</div>
                          </div>
                        ))}
                      </div>
                      {prev && (
                        <div className="grid grid-cols-5 gap-1 text-center mt-1">
                          {["chest","waist","hips","arm","thigh"].map((f) => {
                            if (!m[f] || !prev[f]) return <div key={f} />;
                            const delta = (Number(m[f]) - Number(prev[f])).toFixed(1);
                            const good  = ["waist","hips"].includes(f) ? Number(delta) < 0 : Number(delta) > 0;
                            return (
                              <div key={f} className={`text-[10px] font-bold
                                ${Number(delta) === 0 ? "text-zinc-700" : good ? "text-emerald-400" : "text-red-400"}`}>
                                {Number(delta) > 0 ? `+${delta}` : delta}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>

            {/* ── Backup & Restore ── */}
            <section>
              <SLabel>Backup &amp; Restore</SLabel>
              <div className="mt-3 space-y-2">

                <button onClick={exportData}
                  className="w-full py-3 border border-zinc-700 rounded text-[11px] font-bold tracking-widest text-zinc-200 flex items-center justify-center gap-2 hover:bg-zinc-900 transition-colors">
                  ↓ &nbsp;EXPORT ALL DATA
                </button>

                <button onClick={() => fileInputRef.current?.click()}
                  className="w-full py-3 border border-zinc-700 rounded text-[11px] font-bold tracking-widest text-zinc-200 flex items-center justify-center gap-2 hover:bg-zinc-900 transition-colors">
                  ↑ &nbsp;IMPORT DATA
                </button>
                <input
                  ref={fileInputRef} type="file" accept=".json"
                  onChange={handleFileSelect}
                  className="hidden" />

                {/* Parse error */}
                {importState?.error && (
                  <div className="border border-red-900 rounded p-3 space-y-2">
                    <div className="text-[11px] text-red-400">{importState.error}</div>
                    <button onClick={() => setImportState(null)}
                      className="text-[10px] text-zinc-600 hover:text-zinc-400 transition-colors">
                      dismiss
                    </button>
                  </div>
                )}

                {/* Import preview + confirm */}
                {importState?.preview && (
                  <div className="border border-zinc-600 rounded p-4 space-y-4">
                    <div className="text-[10px] text-zinc-400 uppercase tracking-widest font-bold">
                      File Preview
                    </div>

                    <div className="space-y-2">
                      {[
                        ["Sessions",     importState.preview.sessions],
                        ["Weigh-ins",    importState.preview.weighins],
                        ["Measurements", importState.preview.measurements],
                      ].map(([label, count]) => (
                        <div key={label} className="flex justify-between items-center text-sm">
                          <span className="text-zinc-400">{label}</span>
                          <span className="font-bold">{count} <span className="text-zinc-600 font-normal text-xs">records</span></span>
                        </div>
                      ))}
                      {importState.preview.exported && (
                        <div className="text-[10px] text-zinc-600 pt-2 border-t border-zinc-800">
                          File date: {importState.preview.exported.slice(0, 10)}
                        </div>
                      )}
                    </div>

                    <div className="text-[11px] text-zinc-500 leading-relaxed bg-zinc-900 rounded p-2">
                      <span className="text-zinc-300 font-bold">Merge</span> — adds imported records, keeps everything you already have.<br />
                      <span className="text-zinc-300 font-bold">Replace</span> — deletes all existing data and loads the file.
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <button onClick={() => handleImport("merge")}
                        className="py-3 bg-zinc-800 hover:bg-zinc-700 rounded text-[10px] font-bold tracking-widest text-zinc-100 transition-colors">
                        MERGE
                      </button>
                      <button onClick={() => handleImport("replace")}
                        className="py-3 bg-zinc-950 hover:bg-zinc-900 rounded text-[10px] font-bold tracking-widest text-red-400 border border-red-900 transition-colors">
                        REPLACE ALL
                      </button>
                    </div>

                    <button onClick={() => setImportState(null)}
                      className="w-full text-[10px] text-zinc-700 hover:text-zinc-500 transition-colors">
                      cancel
                    </button>
                  </div>
                )}

                <div className="text-[10px] text-zinc-700 text-center leading-relaxed pt-1">
                  Export creates a .json file you can save as a backup or move between devices.
                </div>
              </div>
            </section>

          </div>
        )}

        {/* STATUS */}
        {tab === "status" && (
          <div className="space-y-3">
            <div className="text-[11px] text-zinc-500 leading-relaxed border-l-2 border-zinc-800 pl-3">
              Advance when S1 ≥ 15 and last set ≥ 12, two sessions in a row.
            </div>
            {STRENGTH_NAMES.map((name) => {
              const status     = getStatus(sessions, name);
              const sc         = SC[status];
              const last       = sessions.find((s) => s.exercise === name);
              const progressions = EX_PROGRESSIONS[name] ?? [];
              const lastVar    = last?.variation;
              const currentIdx = lastVar ? progressions.indexOf(lastVar) : -1;
              const nextVar    = status === "advance" && currentIdx >= 0 && currentIdx < progressions.length - 1
                ? progressions[currentIdx + 1] : null;
              return (
                <div key={name} className={`border ${sc.border} rounded p-3 space-y-2`}>
                  <div className="flex justify-between items-start">
                    <div>
                      <div className="font-bold text-sm">{name}</div>
                      <div className="text-[11px] text-zinc-500">
                        {last ? `${last.variation} · ${last.date}` : "Not logged yet"}
                      </div>
                    </div>
                    <div className={`flex items-center gap-1.5 text-[9px] font-bold tracking-widest ${sc.text}`}>
                      <div className={`w-1.5 h-1.5 rounded-full ${sc.dot}`} />
                      {sc.label}
                    </div>
                  </div>
                  {last && (
                    <div className="flex gap-4">
                      {last.sets.map((r, i) => <SetRow key={i} r={r} i={i} />)}
                    </div>
                  )}
                  {nextVar && (
                    <div className="text-[10px] text-emerald-400 border-t border-emerald-900 pt-2">
                      → Advance to: <span className="font-bold">{nextVar}</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

      </div>
    </div>
  );
}

function Field({ label, children }) {
  return (
    <div>
      <div className="text-[10px] text-zinc-500 uppercase tracking-[0.18em] mb-1.5">{label}</div>
      {children}
    </div>
  );
}

function SLabel({ children }) {
  return <div className="text-[10px] text-zinc-500 uppercase tracking-[0.18em] border-b border-zinc-800 pb-2">{children}</div>;
}

function Empty({ msg }) {
  return <div className="text-zinc-700 text-sm text-center py-6">{msg}</div>;
}
