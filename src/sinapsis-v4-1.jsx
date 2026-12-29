import { useEffect, useMemo, useState } from "react";
import {
  Brain, Play, Pause, RotateCcw, Check, X, Target, Flame,
  Sparkles, Eye, Home, BookOpen, Lightbulb, Zap, Compass,
  ArrowRight, ArrowLeft, GraduationCap,
} from "lucide-react";
import studyDeckData from "./data/documentos-study-decks.json";

const T = {
  bg: "#0A0A0B",
  bgElev: "#121214",
  border: "rgba(255,255,255,0.14)",
  borderStrong: "rgba(255,255,255,0.28)",
  text: "#FFFFFF",
  textMuted: "#B8B8BC",
  textSubtle: "#8B8B90",
  accent: "#00FFE0",
  accentWarm: "#FFE500",
  danger: "#FF6B9D",
};

const exm = (q, opts, correct, expl) =>
  ({ type: "multiple", q, options: opts, correct, explanation: expl });

const DECKS = Object.fromEntries(
  Object.entries(studyDeckData.decks).map(([key, deck]) => [
    key,
    {
      ...deck,
      exercises: Array.isArray(deck.exercises) ? deck.exercises : [],
    },
  ]),
);

function shuffleExercise(ex) {
  const n = ex.options.length;
  const idx = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [idx[i], idx[j]] = [idx[j], idx[i]];
  }
  return {
    options: idx.map((i) => ex.options[i]),
    correct: idx.indexOf(ex.correct),
  };
}

const LEITNER_INTERVALS = [0, 1, 2, 4, 7, 14];
const nextReviewDate = (box) => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + (LEITNER_INTERVALS[box] ?? 0));
  return d.toISOString();
};
const isDue = (cardState) => !cardState?.nextReview || new Date(cardState.nextReview) <= new Date();

export default function Sinapsis() {
  const [progress, setProgress] = useState({});
  const [view, setView] = useState("home");
  const [currentDeck, setCurrentDeck] = useState(null);
  const [queue, setQueue] = useState([]);
  const [queueIdx, setQueueIdx] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [sessionStats, setSessionStats] = useState({ correct: 0, wrong: 0, seen: 0 });
  const [loaded, setLoaded] = useState(false);
  const [learnIdx, setLearnIdx] = useState(0);

  const [exerciseIdx, setExerciseIdx] = useState(0);
  const [exerciseAnswered, setExerciseAnswered] = useState(false);
  const [exerciseSelected, setExerciseSelected] = useState(null);
  const [exerciseStats, setExerciseStats] = useState({ correct: 0, wrong: 0 });
  const [shuffled, setShuffled] = useState(null);

  const [pomoSecs, setPomoSecs] = useState(25 * 60);
  const [pomoRunning, setPomoRunning] = useState(false);
  const [pomoMode, setPomoMode] = useState("focus");
  const [pomoCycles, setPomoCycles] = useState(0);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem("sinapsis:progress");
      if (raw) setProgress(JSON.parse(raw));
    } catch (error) {
      console.error(error);
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      window.localStorage.setItem("sinapsis:progress", JSON.stringify(progress));
    } catch (error) {
      console.error(error);
    }
  }, [progress, loaded]);

  useEffect(() => {
    if (!pomoRunning) return;
    const timer = setInterval(() => {
      setPomoSecs((seconds) => {
        if (seconds <= 1) {
          const wasFocus = pomoMode === "focus";
          setPomoMode(wasFocus ? "break" : "focus");
          setPomoRunning(false);
          if (wasFocus) setPomoCycles((value) => value + 1);
          return wasFocus ? 5 * 60 : 25 * 60;
        }
        return seconds - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [pomoRunning, pomoMode]);

  const resetPomo = () => {
    setPomoRunning(false);
    setPomoMode("focus");
    setPomoSecs(25 * 60);
  };

  const startLearn = (deckKey) => {
    setCurrentDeck(deckKey);
    setLearnIdx(0);
    setView("learn");
  };

  const startExercises = (deckKey) => {
    const deck = DECKS[deckKey];
    if (!deck?.exercises?.length) return;
    setCurrentDeck(deckKey);
    setExerciseIdx(0);
    setExerciseAnswered(false);
    setExerciseSelected(null);
    setExerciseStats({ correct: 0, wrong: 0 });
    setShuffled(shuffleExercise(deck.exercises[0]));
    setView("exercise");
  };

  const answerExercise = (selectedIdx) => {
    if (!shuffled) return;
    const isCorrect = selectedIdx === shuffled.correct;
    setExerciseSelected(selectedIdx);
    setExerciseAnswered(true);
    setExerciseStats((stats) => ({
      correct: stats.correct + (isCorrect ? 1 : 0),
      wrong: stats.wrong + (isCorrect ? 0 : 1),
    }));
  };

  const nextExercise = () => {
    const deck = DECKS[currentDeck];
    if (exerciseIdx + 1 >= deck.exercises.length) {
      setView("home");
      return;
    }
    const nextIdx = exerciseIdx + 1;
    setExerciseIdx(nextIdx);
    setExerciseAnswered(false);
    setExerciseSelected(null);
    setShuffled(shuffleExercise(deck.exercises[nextIdx]));
  };

  const startSession = (deckKey, mode = "due") => {
    const deck = DECKS[deckKey];
    const all = deck.cards.map((card, index) => {
      const id = `${deckKey}:${index}`;
      const state = progress[id] || { box: 1, nextReview: null, lastSeen: null };
      return { ...card, id, deckKey, ...state };
    });
    let q = mode === "due" ? all.filter(isDue) : [...all];
    if (!q.length) q = [...all];
    for (let i = q.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [q[i], q[j]] = [q[j], q[i]];
    }
    setCurrentDeck(deckKey);
    setQueue(q);
    setQueueIdx(0);
    setRevealed(false);
    setSessionStats({ correct: 0, wrong: 0, seen: 0 });
    setView("study");
  };

  const answer = (correct) => {
    const card = queue[queueIdx];
    if (!card) return;
    const prevBox = progress[card.id]?.box ?? 1;
    const newBox = correct ? Math.min(5, prevBox + 1) : 1;
    setProgress((value) => ({
      ...value,
      [card.id]: {
        box: newBox,
        nextReview: nextReviewDate(newBox),
        lastSeen: new Date().toISOString(),
      },
    }));
    setSessionStats((stats) => ({
      correct: stats.correct + (correct ? 1 : 0),
      wrong: stats.wrong + (correct ? 0 : 1),
      seen: stats.seen + 1,
    }));
    if (queueIdx + 1 >= queue.length) {
      setTimeout(() => setView("stats"), 250);
    } else {
      setQueueIdx(queueIdx + 1);
      setRevealed(false);
    }
  };

  useEffect(() => {
    if (view !== "study") return;
    const handler = (event) => {
      if ((event.key === " " || event.key === "Enter") && !revealed) {
        event.preventDefault();
        setRevealed(true);
      } else if (revealed && event.key === "ArrowRight") {
        answer(true);
      } else if (revealed && event.key === "ArrowLeft") {
        answer(false);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [view, revealed, queueIdx, queue]);

  const currentCard = queue[queueIdx];
  const deckInfo = currentDeck ? DECKS[currentDeck] : null;

  const globalStats = useMemo(() => {
    const total = Object.values(DECKS).reduce((sum, deck) => sum + deck.cards.length, 0);
    const mastered = Object.values(progress).filter((item) => item.box >= 4).length;
    const dueToday = Object.entries(DECKS).reduce((acc, [deckKey, deck]) => {
      deck.cards.forEach((_, index) => {
        const state = progress[`${deckKey}:${index}`];
        if (!state || new Date(state.nextReview) <= new Date()) acc += 1;
      });
      return acc;
    }, 0);
    return { total, mastered, dueToday };
  }, [progress]);

  const fmtTime = (seconds) =>
    `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;

  return (
    <div
      style={{
        minHeight: "100vh",
        width: "100%",
        background: T.bg,
        color: T.text,
        fontFamily: "'DM Sans', system-ui, -apple-system, sans-serif",
        position: "relative",
        overflowX: "hidden",
      }}
    >
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=JetBrains+Mono:wght@300;400;500;700&family=DM+Sans:wght@400;500;700;900&display=swap');
        html, body, #root { background: ${T.bg} !important; color: ${T.text}; margin: 0; padding: 0; }
        * { -webkit-tap-highlight-color: transparent; box-sizing: border-box; }
        .font-display { font-family: 'Instrument Serif', Georgia, serif; font-weight: 400; }
        .font-mono { font-family: 'JetBrains Mono', 'SF Mono', Consolas, monospace; }
        button:focus-visible, [role="button"]:focus-visible, a:focus-visible {
          outline: 2px solid ${T.accent} !important;
          outline-offset: 2px;
        }
        button:focus:not(:focus-visible) { outline: none; }
        button { min-height: 44px; }
        .flip-container { perspective: 1200px; }
        .flip-inner {
          position: relative; width: 100%; min-height: 340px;
          transition: transform 0.55s cubic-bezier(0.22, 1, 0.36, 1);
          transform-style: preserve-3d;
        }
        .flip-inner.flipped { transform: rotateY(180deg); }
        .flip-face { position: absolute; inset: 0; backface-visibility: hidden; -webkit-backface-visibility: hidden; }
        .flip-face.back { transform: rotateY(180deg); }
        @keyframes pulse-slow { 0%, 100% { opacity: 0.4 } 50% { opacity: 1 } }
        .pulse-slow { animation: pulse-slow 2.5s ease-in-out infinite; }
        @keyframes slide-in { from { opacity: 0; transform: translateY(12px); } to { opacity: 1; transform: translateY(0); } }
        .slide-in { animation: slide-in 0.4s cubic-bezier(0.22, 1, 0.36, 1) both; }
        @media (prefers-reduced-motion: reduce) {
          *, *::before, *::after { animation-duration: 0.01ms !important; transition-duration: 0.01ms !important; }
          .flip-inner { transition: none !important; }
        }
      `}</style>

      <header
        role="banner"
        style={{
          borderBottom: `1px solid ${T.border}`,
          position: "relative",
          zIndex: 10,
          background: `radial-gradient(ellipse 600px 300px at 20% 0%, rgba(0,255,224,0.06), transparent 60%), ${T.bg}`,
        }}
      >
        <div
          style={{
            maxWidth: 1100,
            margin: "0 auto",
            padding: "16px 20px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
          }}
        >
          <button
            onClick={() => setView("home")}
            aria-label="Ir al inicio"
            style={{
              display: "flex",
              alignItems: "center",
              gap: 12,
              background: "transparent",
              border: "none",
              cursor: "pointer",
              padding: 4,
              color: T.text,
              minHeight: "auto",
            }}
          >
            <div
              style={{
                width: 38,
                height: 38,
                border: `1px solid ${T.borderStrong}`,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: T.accent,
              }}
            >
              <Brain size={18} aria-hidden="true" />
            </div>
            <div style={{ textAlign: "left" }}>
              <h1 className="font-display" style={{ fontSize: 24, lineHeight: 1, margin: 0, letterSpacing: "-0.02em", color: T.text }}>
                sinapsis<span style={{ fontStyle: "italic", color: T.accent }}>·</span>
              </h1>
              <p className="font-mono" style={{ fontSize: 10, color: T.textSubtle, letterSpacing: "0.2em", textTransform: "uppercase", margin: "4px 0 0" }}>
                DOCUMENTOS → DECKS · {studyDeckData.deckCount} MATERIAS
              </p>
            </div>
          </button>

          <div role="group" aria-label="Temporizador Pomodoro" style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 12px", border: `1px solid ${pomoMode === "focus" ? T.accent + "55" : T.accentWarm + "55"}` }}>
              <span
                className={pomoRunning ? "pulse-slow" : ""}
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: "50%",
                  background: pomoRunning ? T.accent : T.textSubtle,
                  flexShrink: 0,
                }}
                aria-hidden="true"
              />
              <span className="font-mono" style={{ fontSize: 12, letterSpacing: "0.08em", color: T.text }} aria-live="polite">
                {pomoMode === "focus" ? "FOCUS" : "BREAK"} · {fmtTime(pomoSecs)}
              </span>
            </div>
            <button
              onClick={() => setPomoRunning(!pomoRunning)}
              aria-label={pomoRunning ? "Pausar pomodoro" : "Iniciar pomodoro"}
              aria-pressed={pomoRunning}
              style={{
                width: 44,
                height: 44,
                minWidth: 44,
                border: `1px solid ${T.borderStrong}`,
                background: "transparent",
                color: pomoRunning ? T.accent : T.text,
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              {pomoRunning ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
            </button>
            <button
              onClick={resetPomo}
              aria-label="Reiniciar pomodoro"
              style={{
                width: 44,
                height: 44,
                minWidth: 44,
                border: `1px solid ${T.borderStrong}`,
                background: "transparent",
                color: T.text,
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <RotateCcw size={15} aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      <main role="main" style={{ maxWidth: 1100, margin: "0 auto", padding: "28px 20px 40px", position: "relative", zIndex: 10 }}>
        {view === "home" && (
          <HomeView
            decks={DECKS}
            progress={progress}
            onLearn={startLearn}
            onStudy={(key) => startSession(key, "due")}
            onExercises={startExercises}
            globalStats={globalStats}
            pomoCycles={pomoCycles}
            generatedAt={studyDeckData.generatedAt}
          />
        )}
        {view === "learn" && deckInfo && (
          <LearnView
            deckInfo={deckInfo}
            idx={learnIdx}
            total={deckInfo.cards.length}
            card={deckInfo.cards[learnIdx]}
            onPrev={() => setLearnIdx(Math.max(0, learnIdx - 1))}
            onNext={() => setLearnIdx(Math.min(deckInfo.cards.length - 1, learnIdx + 1))}
            onFinish={() => startSession(currentDeck, "all")}
            onBack={() => setView("home")}
          />
        )}
        {view === "exercise" && deckInfo && deckInfo.exercises.length > 0 && shuffled && (
          <ExerciseView
            deckInfo={deckInfo}
            exercise={deckInfo.exercises[exerciseIdx]}
            shuffled={shuffled}
            idx={exerciseIdx}
            total={deckInfo.exercises.length}
            answered={exerciseAnswered}
            selected={exerciseSelected}
            stats={exerciseStats}
            onAnswer={answerExercise}
            onNext={nextExercise}
            onBack={() => setView("home")}
          />
        )}
        {view === "study" && currentCard && (
          <StudyView
            card={currentCard}
            deckInfo={deckInfo}
            idx={queueIdx}
            total={queue.length}
            revealed={revealed}
            onReveal={() => setRevealed(true)}
            onAnswer={answer}
            stats={sessionStats}
            box={progress[currentCard.id]?.box ?? 1}
          />
        )}
        {view === "stats" && (
          <StatsView
            stats={sessionStats}
            onBack={() => setView("home")}
            onRepeat={() => currentDeck && startSession(currentDeck, "all")}
          />
        )}
      </main>

      <footer style={{ maxWidth: 1100, margin: "20px auto 0", padding: "16px 20px 24px", borderTop: `1px solid ${T.border}`, position: "relative", zIndex: 10 }}>
        <p className="font-mono" style={{ fontSize: 10, color: T.textSubtle, letterSpacing: "0.1em", margin: 0, lineHeight: 1.6 }}>
          DOCUMENTOS REALES → RESUMENES → APRENDER → PRACTICAR · LEITNER 5 CAJAS · POMODORO 25/5
        </p>
      </footer>
    </div>
  );
}

function HomeView({ decks, progress, onLearn, onStudy, onExercises, globalStats, pomoCycles, generatedAt }) {
  const cuatrimestres = [...new Set(Object.values(decks).map((deck) => deck.cuat))].sort((a, b) => a - b);
  const getDeckStats = (key) => {
    const deck = decks[key];
    let mastered = 0;
    let due = 0;
    let started = 0;
    deck.cards.forEach((_, index) => {
      const state = progress[`${key}:${index}`];
      if (state) started += 1;
      if (state?.box >= 4) mastered += 1;
      if (!state || new Date(state.nextReview) <= new Date()) due += 1;
    });
    return { mastered, due, total: deck.cards.length, started };
  };

  const prettyDate = new Intl.DateTimeFormat("es-AR", { dateStyle: "medium", timeStyle: "short" }).format(new Date(generatedAt));

  return (
    <div className="slide-in">
      <section aria-labelledby="hero-title" style={{ marginBottom: 36 }}>
        <p className="font-mono" style={{ fontSize: 11, color: T.accent, letterSpacing: "0.25em", margin: "0 0 14px" }}>
          APRENDER DESDE TUS DOCUMENTOS
        </p>
        <h2 id="hero-title" className="font-display" style={{ fontSize: "clamp(34px, 8.5vw, 64px)", lineHeight: 1.02, margin: "0 0 18px", letterSpacing: "-0.02em", color: T.text }}>
          <em style={{ color: T.accent }}>La misma app</em>, pero con temas sacados de tu carpeta real.
        </h2>
        <p style={{ color: T.textMuted, fontSize: 16, lineHeight: 1.55, maxWidth: 620, margin: "0 0 14px" }}>
          Cada deck resume material encontrado en `Documentos`. La lectura prioriza apuntes, PDFs, clases y prácticas con texto extraíble para transformarlos en tarjetas estudiables.
        </p>
        <p style={{ color: T.textMuted, fontSize: 16, lineHeight: 1.55, maxWidth: 620, margin: "0 0 14px" }}>
          Actualización del dataset: <strong style={{ color: T.text }}>{prettyDate}</strong>. Si sumás o cambiás archivos, se puede regenerar el contenido.
        </p>
        <p style={{ color: T.textMuted, fontSize: 16, lineHeight: 1.55, maxWidth: 620, margin: "0 0 28px" }}>
          Ruta sugerida: primero <strong style={{ color: T.text }}>Leer</strong> para entender el panorama y después <strong style={{ color: T.text }}>Flash</strong> para consolidar con Leitner.
        </p>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10 }}>
          <StatTile label="PENDIENTES HOY" value={globalStats.dueToday} accent={T.accent} icon={<Target size={14} aria-hidden="true" />} />
          <StatTile label="DOMINADAS" value={globalStats.mastered} suffix={`/${globalStats.total}`} accent={T.accentWarm} icon={<Check size={14} aria-hidden="true" />} />
          <StatTile label="POMOS HOY" value={pomoCycles} accent={T.danger} icon={<Flame size={14} aria-hidden="true" />} />
        </div>
      </section>

      {cuatrimestres.map((cuat) => {
        const entries = Object.entries(decks).filter(([_, deck]) => deck.cuat === cuat);
        if (!entries.length) return null;
        return (
          <section key={cuat} aria-labelledby={`cuat-${cuat}`} style={{ marginBottom: 36 }}>
            <div style={{ display: "flex", alignItems: "baseline", gap: 14, marginBottom: 14 }}>
              {cuat === 0 ? (
                <>
                  <span className="font-mono" style={{ fontSize: 11, color: "#10B981", letterSpacing: "0.2em" }}>
                    PRE · BASE
                  </span>
                  <span id={`cuat-${cuat}`} className="font-display" style={{ fontSize: 30, fontStyle: "italic", color: T.text, lineHeight: 1 }}>
                    Ingreso y apoyo
                  </span>
                </>
              ) : (
                <>
                  <span className="font-mono" style={{ fontSize: 11, color: T.textSubtle, letterSpacing: "0.15em" }}>
                    CUATRIMESTRE
                  </span>
                  <span id={`cuat-${cuat}`} className="font-display" style={{ fontSize: 34, fontStyle: "italic", color: T.text, lineHeight: 1 }}>
                    {cuat}
                  </span>
                </>
              )}
              <div style={{ flex: 1, height: 1, background: T.border }} aria-hidden="true" />
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 12 }}>
              {entries.map(([key, deck]) => {
                const stats = getDeckStats(key);
                const pct = stats.total > 0 ? (stats.mastered / stats.total) * 100 : 0;
                const isNew = stats.started === 0;
                const hasExercises = deck.exercises.length > 0;
                return (
                  <div key={key} style={{ position: "relative", border: `1px solid ${T.border}`, background: "rgba(255,255,255,0.015)", padding: "14px 14px 14px 20px", overflow: "hidden" }}>
                    <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 3, background: deck.color }} aria-hidden="true" />

                    <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12, marginBottom: 12 }}>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 6, flexWrap: "wrap" }}>
                          <span className="font-mono" style={{ fontSize: 10, color: T.textSubtle, letterSpacing: "0.1em" }}>
                            {deck.code}
                          </span>
                          {isNew && <span className="font-mono" style={{ fontSize: 10, color: T.accent }}>● nuevo</span>}
                          {!isNew && stats.due > 0 && <span className="font-mono" style={{ fontSize: 10, color: T.accent }}>● {stats.due} pend.</span>}
                        </div>
                        <h3 className="font-display" style={{ fontSize: 19, lineHeight: 1.15, margin: 0, color: T.text }}>
                          {deck.name}
                        </h3>
                      </div>
                      <div className="font-mono" style={{ width: 40, height: 40, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 16, color: deck.color, border: `1px solid ${deck.color}55` }} aria-hidden="true">
                        {deck.icon}
                      </div>
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
                      <div role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} aria-label="Progreso dominado" style={{ flex: 1, height: 2, background: "rgba(255,255,255,0.1)", position: "relative", overflow: "hidden" }}>
                        <div style={{ height: "100%", width: `${pct}%`, background: deck.color, transition: "width 0.5s" }} />
                      </div>
                      <span className="font-mono" style={{ fontSize: 10, color: T.textMuted, fontVariantNumeric: "tabular-nums" }}>
                        {stats.mastered}/{stats.total}
                      </span>
                    </div>

                    <p style={{ color: T.textMuted, fontSize: 13, lineHeight: 1.5, margin: "0 0 12px" }}>
                      {deck.totalDocuments} documentos detectados · {deck.sources?.length || 0} fuentes resumidas para lectura.
                    </p>

                    <div style={{ display: "grid", gridTemplateColumns: hasExercises ? "1fr 1fr 1fr" : "1fr 1fr", gap: 6 }}>
                      <button
                        onClick={() => onLearn(key)}
                        aria-label={`Aprender ${deck.name}`}
                        style={{
                          padding: "10px 4px",
                          minHeight: 42,
                          border: `1px solid ${T.accent}55`,
                          background: "transparent",
                          color: T.accent,
                          cursor: "pointer",
                          fontFamily: "'JetBrains Mono', monospace",
                          fontSize: 10.5,
                          letterSpacing: "0.08em",
                          textTransform: "uppercase",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          gap: 5,
                        }}
                      >
                        <BookOpen size={12} aria-hidden="true" /> Leer
                      </button>
                      <button
                        onClick={() => onStudy(key)}
                        aria-label={`Practicar ${deck.name}`}
                        disabled={isNew}
                        style={{
                          padding: "10px 4px",
                          minHeight: 42,
                          border: `1px solid ${isNew ? T.border : T.borderStrong}`,
                          background: "transparent",
                          color: isNew ? T.textSubtle : T.text,
                          cursor: isNew ? "not-allowed" : "pointer",
                          fontFamily: "'JetBrains Mono', monospace",
                          fontSize: 10.5,
                          letterSpacing: "0.08em",
                          textTransform: "uppercase",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          gap: 5,
                          opacity: isNew ? 0.5 : 1,
                        }}
                        title={isNew ? "Primero hacé el modo Leer al menos una vez" : "Practicar con Leitner"}
                      >
                        <Zap size={12} aria-hidden="true" /> Flash
                      </button>
                      {hasExercises && (
                        <button
                          onClick={() => onExercises(key)}
                          aria-label={`Ejercicios de ${deck.name}`}
                          style={{
                            padding: "10px 4px",
                            minHeight: 42,
                            border: `1px solid ${T.accentWarm}55`,
                            background: "transparent",
                            color: T.accentWarm,
                            cursor: "pointer",
                            fontFamily: "'JetBrains Mono', monospace",
                            fontSize: 10.5,
                            letterSpacing: "0.08em",
                            textTransform: "uppercase",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            gap: 5,
                          }}
                        >
                          <Target size={12} aria-hidden="true" /> Ejerc
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function StatTile({ label, value, suffix, accent, icon }) {
  return (
    <div style={{ border: `1px solid ${T.border}`, background: "rgba(255,255,255,0.015)", padding: 13 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
        <span className="font-mono" style={{ fontSize: 9.5, color: T.textSubtle, letterSpacing: "0.1em" }}>{label}</span>
        <span style={{ color: accent }}>{icon}</span>
      </div>
      <div style={{ display: "flex", alignItems: "baseline", gap: 3 }}>
        <span className="font-display" style={{ fontSize: 38, lineHeight: 1, color: accent }}>{value}</span>
        {suffix && <span className="font-mono" style={{ fontSize: 12, color: T.textSubtle }}>{suffix}</span>}
      </div>
    </div>
  );
}

function LearnView({ deckInfo, idx, total, card, onPrev, onNext, onFinish, onBack }) {
  const isLast = idx === total - 1;
  const pct = ((idx + 1) / total) * 100;

  return (
    <div className="slide-in" role="region" aria-label="Modo aprender">
      <div style={{ marginBottom: 18 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8, flexWrap: "wrap" }}>
          <span className="font-mono" style={{ fontSize: 10, letterSpacing: "0.2em", color: T.accent }}>
            MODO APRENDER
          </span>
          <span style={{ color: T.textSubtle }} aria-hidden="true">·</span>
          <span className="font-mono" style={{ fontSize: 10, color: T.textMuted, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", flex: 1, minWidth: 0 }}>
            {deckInfo.name}
          </span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div role="progressbar" aria-valuenow={idx + 1} aria-valuemin={1} aria-valuemax={total} aria-label={`Tarjeta ${idx + 1} de ${total}`} style={{ flex: 1, height: 2, background: "rgba(255,255,255,0.1)", overflow: "hidden" }}>
            <div style={{ height: "100%", width: `${pct}%`, background: deckInfo.color, transition: "width 0.5s" }} />
          </div>
          <span className="font-mono" style={{ fontSize: 12, color: T.textMuted, fontVariantNumeric: "tabular-nums" }}>
            {idx + 1}/{total}
          </span>
        </div>
      </div>

      <article style={{ border: `1px solid ${deckInfo.color}55`, background: `linear-gradient(135deg, ${deckInfo.color}10 0%, transparent 70%), ${T.bgElev}`, padding: "22px 20px", marginBottom: 16 }}>
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12, marginBottom: 16 }}>
          <span className="font-mono" style={{ fontSize: 11, letterSpacing: "0.18em", color: deckInfo.color }}>
            CONCEPTO
          </span>
          <div className="font-mono" style={{ width: 40, height: 40, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 16, color: deckInfo.color, border: `1px solid ${deckInfo.color}70` }} aria-hidden="true">{deckInfo.icon}</div>
        </div>

        <h2 className="font-display" style={{ fontSize: "clamp(22px, 5.5vw, 32px)", lineHeight: 1.15, margin: "0 0 20px", letterSpacing: "-0.01em", color: T.text }}>
          {card.q}
        </h2>

        <LearnSection label="DEFINICIÓN" icon={<Compass size={12} aria-hidden="true" />} color={deckInfo.color}>
          {card.a}
        </LearnSection>
        <LearnSection label="EN CRIOLLO" icon={<Lightbulb size={12} aria-hidden="true" />} color={deckInfo.color}>
          {card.intuition}
        </LearnSection>
        <LearnSection label="EJEMPLO" icon={<Eye size={12} aria-hidden="true" />} color={deckInfo.color}>
          {card.example}
        </LearnSection>
        <LearnSection label="CÓMO SE APLICA" icon={<Zap size={12} aria-hidden="true" />} color={deckInfo.color} last>
          {card.application}
        </LearnSection>

        {card.hint && (
          <div className="font-mono" style={{ marginTop: 14, display: "inline-flex", alignItems: "center", gap: 8, padding: "7px 11px", fontSize: 12, color: deckInfo.color, border: `1px solid ${deckInfo.color}70` }}>
            <Sparkles size={12} aria-hidden="true" /> {card.hint}
          </div>
        )}
      </article>

      <div style={{ display: "grid", gridTemplateColumns: idx > 0 ? "1fr 1fr" : "1fr", gap: 10, marginBottom: 12 }}>
        {idx > 0 && (
          <button
            onClick={onPrev}
            aria-label="Tarjeta anterior"
            style={{ padding: "14px", minHeight: 52, border: `1px solid ${T.borderStrong}`, background: "transparent", color: T.text, cursor: "pointer", fontFamily: "'JetBrains Mono', monospace", fontSize: 12, letterSpacing: "0.14em", textTransform: "uppercase", display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}
          >
            <ArrowLeft size={14} aria-hidden="true" /> Anterior
          </button>
        )}
        {!isLast ? (
          <button
            onClick={onNext}
            aria-label="Siguiente tarjeta"
            style={{ padding: "14px", minHeight: 52, border: `1px solid ${T.accent}70`, background: "transparent", color: T.accent, cursor: "pointer", fontFamily: "'JetBrains Mono', monospace", fontSize: 12, letterSpacing: "0.14em", textTransform: "uppercase", display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}
          >
            Siguiente <ArrowRight size={14} aria-hidden="true" />
          </button>
        ) : (
          <button
            onClick={onFinish}
            aria-label="Pasar a practicar este deck"
            style={{ padding: "14px", minHeight: 52, border: `1px solid ${T.accent}`, background: `${T.accent}15`, color: T.accent, cursor: "pointer", fontFamily: "'JetBrains Mono', monospace", fontSize: 12, letterSpacing: "0.14em", textTransform: "uppercase", display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}
          >
            <GraduationCap size={14} aria-hidden="true" /> Pasar a practicar →
          </button>
        )}
      </div>

      <button
        onClick={onBack}
        aria-label="Volver al inicio"
        style={{ width: "100%", padding: "10px", minHeight: 40, border: "none", background: "transparent", color: T.textMuted, cursor: "pointer", fontFamily: "'JetBrains Mono', monospace", fontSize: 11, letterSpacing: "0.14em", textTransform: "uppercase" }}
      >
        ← volver al inicio
      </button>
    </div>
  );
}

function LearnSection({ label, icon, color, children, last }) {
  return (
    <div style={{ marginBottom: last ? 0 : 16, paddingBottom: last ? 0 : 16, borderBottom: last ? "none" : `1px solid ${T.border}` }}>
      <div className="font-mono" style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 10, letterSpacing: "0.2em", color, marginBottom: 8 }}>
        {icon} {label}
      </div>
      <p style={{ fontSize: "clamp(15px, 3.5vw, 17px)", lineHeight: 1.55, color: T.text, margin: 0 }}>
        {children}
      </p>
    </div>
  );
}

function StudyView({ card, deckInfo, idx, total, revealed, onReveal, onAnswer, stats, box }) {
  const pct = (idx / total) * 100;

  return (
    <div className="slide-in" role="region" aria-label="Sesión de práctica">
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 18, gap: 14 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
            <span className="font-mono" style={{ fontSize: 10, color: T.textSubtle, letterSpacing: "0.1em" }}>{deckInfo.code}</span>
            <span style={{ color: T.textSubtle }} aria-hidden="true">·</span>
            <span className="font-mono" style={{ fontSize: 10, color: T.textMuted, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
              {deckInfo.name}
            </span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div role="progressbar" aria-valuenow={idx + 1} aria-valuemin={1} aria-valuemax={total} aria-label={`Carta ${idx + 1} de ${total}`} style={{ flex: 1, height: 2, background: "rgba(255,255,255,0.1)", overflow: "hidden" }}>
              <div style={{ height: "100%", width: `${pct}%`, background: deckInfo.color, transition: "width 0.5s" }} />
            </div>
            <span className="font-mono" style={{ fontSize: 12, color: T.textMuted, fontVariantNumeric: "tabular-nums" }}>
              {idx + 1}/{total}
            </span>
          </div>
        </div>
        <div className="font-mono" style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12 }} role="status" aria-label={`Acertadas ${stats.correct}, falladas ${stats.wrong}`}>
          <span style={{ color: T.accent }}>✓ {stats.correct}</span>
          <span style={{ color: T.textSubtle }} aria-hidden="true">·</span>
          <span style={{ color: T.danger }}>✗ {stats.wrong}</span>
        </div>
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 5, marginBottom: 14, flexWrap: "wrap" }} aria-label={`Caja Leitner ${box} de 5`}>
        <span className="font-mono" style={{ fontSize: 10, color: T.textSubtle, letterSpacing: "0.12em", marginRight: 6 }}>CAJA</span>
        {[1, 2, 3, 4, 5].map((b) => (
          <div key={b} style={{ height: 3, width: 22, background: b <= box ? deckInfo.color : "rgba(255,255,255,0.15)", transition: "background 0.3s" }} aria-hidden="true" />
        ))}
        <span className="font-mono" style={{ fontSize: 10, color: T.textMuted, marginLeft: 4 }}>{box}/5</span>
      </div>

      <div className="flip-container" style={{ marginBottom: 18 }}>
        <div className={`flip-inner ${revealed ? "flipped" : ""}`}>
          <div className="flip-face" aria-hidden={revealed} style={{ border: `1px solid ${deckInfo.color}55`, padding: "24px 22px", display: "flex", flexDirection: "column", justifyContent: "space-between", background: `linear-gradient(135deg, ${deckInfo.color}12 0%, transparent 60%), ${T.bgElev}`, minHeight: 340 }}>
            <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 20 }}>
              <span className="font-mono" style={{ fontSize: 11, letterSpacing: "0.18em", color: deckInfo.color }}>PREGUNTA</span>
              <div className="font-mono" style={{ width: 44, height: 44, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 18, color: deckInfo.color, border: `1px solid ${deckInfo.color}70`, flexShrink: 0 }} aria-hidden="true">{deckInfo.icon}</div>
            </div>
            <h2 className="font-display" style={{ fontSize: "clamp(22px, 5.5vw, 36px)", lineHeight: 1.2, margin: 0, letterSpacing: "-0.01em", color: T.text }}>{card.q}</h2>
            <div style={{ marginTop: 20, display: "flex", alignItems: "center", gap: 8, color: T.textMuted, fontSize: 12 }} className="font-mono">
              <Eye size={12} aria-hidden="true" /> pensala antes de ver la respuesta
            </div>
          </div>

          <div className="flip-face back" aria-hidden={!revealed} style={{ border: `1px solid ${deckInfo.color}80`, padding: "22px 20px", background: `linear-gradient(135deg, ${deckInfo.color}1F 0%, transparent 60%), ${T.bgElev}`, minHeight: 340, overflow: "auto" }}>
            <div className="font-mono" style={{ fontSize: 11, letterSpacing: "0.18em", color: deckInfo.color, marginBottom: 14 }}>
              RESPUESTA
            </div>
            <p style={{ fontSize: "clamp(15px, 3.5vw, 18px)", lineHeight: 1.5, color: T.text, margin: "0 0 14px" }}>
              {card.a}
            </p>
            <div style={{ paddingTop: 12, borderTop: `1px solid ${T.border}` }}>
              <div className="font-mono" style={{ fontSize: 10, letterSpacing: "0.15em", color: deckInfo.color, marginBottom: 6 }}>
                EJEMPLO
              </div>
              <p style={{ fontSize: 14, lineHeight: 1.5, color: T.textMuted, margin: 0 }}>{card.example}</p>
            </div>
            {card.hint && (
              <div className="font-mono" style={{ marginTop: 14, display: "inline-flex", alignItems: "center", gap: 8, padding: "6px 10px", fontSize: 11, color: deckInfo.color, border: `1px solid ${deckInfo.color}70` }}>
                <Sparkles size={11} aria-hidden="true" /> {card.hint}
              </div>
            )}
          </div>
        </div>
      </div>

      {!revealed ? (
        <button
          onClick={onReveal}
          aria-label="Revelar respuesta"
          style={{ width: "100%", padding: "16px", minHeight: 56, border: `1px solid ${T.borderStrong}`, background: "transparent", color: T.text, cursor: "pointer", fontFamily: "'JetBrains Mono', monospace", fontSize: 13, letterSpacing: "0.18em", textTransform: "uppercase" }}
        >
          Revelar respuesta →
        </button>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <button
            onClick={() => onAnswer(false)}
            aria-label="Marcar como fallada, vuelve a caja 1"
            style={{ padding: "16px", minHeight: 56, border: `1px solid ${T.danger}70`, background: "transparent", color: T.danger, cursor: "pointer", fontFamily: "'JetBrains Mono', monospace", fontSize: 13, letterSpacing: "0.16em", textTransform: "uppercase", display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}
          >
            <X size={16} aria-hidden="true" /> Fallé
          </button>
          <button
            onClick={() => onAnswer(true)}
            aria-label="Marcar como acertada, sube de caja"
            style={{ padding: "16px", minHeight: 56, border: `1px solid ${T.accent}70`, background: "transparent", color: T.accent, cursor: "pointer", fontFamily: "'JetBrains Mono', monospace", fontSize: 13, letterSpacing: "0.16em", textTransform: "uppercase", display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}
          >
            <Check size={16} aria-hidden="true" /> La supe
          </button>
        </div>
      )}

      <p className="font-mono" style={{ textAlign: "center", fontSize: 10, color: T.textMuted, marginTop: 14, letterSpacing: "0.12em" }}>
        {revealed ? "TU HONESTIDAD DEFINE LA CURVA DE OLVIDO" : "ACTIVE RECALL · NO TRAMPEES"}
      </p>
    </div>
  );
}

function StatsView({ stats, onBack, onRepeat }) {
  const pct = stats.seen > 0 ? Math.round((stats.correct / stats.seen) * 100) : 0;
  const msg =
    pct >= 85 ? "excelente — subís de caja casi todo" :
    pct >= 65 ? "sólido — el resto vuelve en 2 días" :
    pct >= 40 ? "va — seguí mañana con las falladas" :
    "volvé al modo Aprender y repasá con calma";

  return (
    <div className="slide-in" role="region" aria-labelledby="stats-title" style={{ maxWidth: 640, margin: "16px auto 0" }}>
      <p className="font-mono" style={{ fontSize: 11, color: T.accent, letterSpacing: "0.25em", margin: "0 0 10px" }}>
        SESIÓN COMPLETADA
      </p>
      <h2 id="stats-title" className="font-display" style={{ fontSize: "clamp(64px, 18vw, 128px)", lineHeight: 1, margin: "0 0 6px", color: T.text }}>
        {pct}<span style={{ color: T.textSubtle, fontSize: "0.6em" }}>%</span>
      </h2>
      <p className="font-display" style={{ fontSize: "clamp(20px, 5vw, 28px)", fontStyle: "italic", color: T.textMuted, margin: "0 0 28px", lineHeight: 1.3 }}>
        {msg}
      </p>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10, marginBottom: 28 }}>
        <StatTile label="VISTAS" value={stats.seen} accent={T.text} icon={<Eye size={14} aria-hidden="true" />} />
        <StatTile label="ACERTADAS" value={stats.correct} accent={T.accent} icon={<Check size={14} aria-hidden="true" />} />
        <StatTile label="FALLADAS" value={stats.wrong} accent={T.danger} icon={<X size={14} aria-hidden="true" />} />
      </div>

      <div style={{ border: `1px solid ${T.border}`, padding: 16, marginBottom: 24, background: "rgba(255,255,255,0.015)" }}>
        <p className="font-mono" style={{ fontSize: 10, color: T.textSubtle, letterSpacing: "0.12em", margin: "0 0 6px" }}>
          PRÓXIMA REVISIÓN
        </p>
        <p style={{ color: T.textMuted, fontSize: 15, lineHeight: 1.5, margin: 0 }}>
          Las acertadas suben de caja. Las falladas vuelven a caja 1 — las ves mañana. Volvé {stats.correct > 0 ? "en 1-2 días" : "mañana"} para consolidar.
        </p>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        <button
          onClick={onBack}
          aria-label="Volver al inicio"
          style={{ padding: 14, minHeight: 52, border: `1px solid ${T.borderStrong}`, background: "transparent", color: T.text, cursor: "pointer", fontFamily: "'JetBrains Mono', monospace", fontSize: 12, letterSpacing: "0.14em", textTransform: "uppercase", display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}
        >
          <Home size={14} aria-hidden="true" /> Volver
        </button>
        <button
          onClick={onRepeat}
          aria-label="Repetir este deck completo"
          style={{ padding: 14, minHeight: 52, border: `1px solid ${T.accent}70`, background: "transparent", color: T.accent, cursor: "pointer", fontFamily: "'JetBrains Mono', monospace", fontSize: 12, letterSpacing: "0.14em", textTransform: "uppercase", display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}
        >
          <RotateCcw size={14} aria-hidden="true" /> Repetir deck
        </button>
      </div>
    </div>
  );
}

function ExerciseView({ deckInfo, exercise, shuffled, idx, total, answered, selected, stats, onAnswer, onNext, onBack }) {
  const pct = ((idx + 1) / total) * 100;
  const isCorrect = answered && selected === shuffled.correct;

  return (
    <div className="slide-in" role="region" aria-label="Modo ejercicios">
      <div style={{ marginBottom: 18 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8, flexWrap: "wrap" }}>
          <span className="font-mono" style={{ fontSize: 10, letterSpacing: "0.2em", color: deckInfo.color }}>
            MODO EJERCICIOS
          </span>
          <span style={{ color: T.textSubtle }} aria-hidden="true">·</span>
          <span className="font-mono" style={{ fontSize: 10, color: T.textMuted, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", flex: 1, minWidth: 0 }}>
            {deckInfo.name}
          </span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div role="progressbar" aria-valuenow={idx + 1} aria-valuemin={1} aria-valuemax={total} aria-label={`Ejercicio ${idx + 1} de ${total}`} style={{ flex: 1, height: 2, background: "rgba(255,255,255,0.1)", overflow: "hidden" }}>
            <div style={{ height: "100%", width: `${pct}%`, background: deckInfo.color, transition: "width 0.5s" }} />
          </div>
          <span className="font-mono" style={{ fontSize: 12, color: T.textMuted, fontVariantNumeric: "tabular-nums" }}>
            {idx + 1}/{total}
          </span>
        </div>
        <div className="font-mono" style={{ display: "flex", gap: 10, fontSize: 11, marginTop: 8 }}>
          <span style={{ color: T.accent }}>✓ {stats.correct}</span>
          <span style={{ color: T.danger }}>✗ {stats.wrong}</span>
        </div>
      </div>

      <article style={{ border: `1px solid ${deckInfo.color}55`, background: `linear-gradient(135deg, ${deckInfo.color}10 0%, transparent 70%), ${T.bgElev}`, padding: "22px 20px", marginBottom: 16 }}>
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12, marginBottom: 16 }}>
          <span className="font-mono" style={{ fontSize: 11, letterSpacing: "0.18em", color: deckInfo.color }}>
            RESOLVÉ
          </span>
          <div className="font-mono" style={{ width: 40, height: 40, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 16, color: deckInfo.color, border: `1px solid ${deckInfo.color}70` }} aria-hidden="true">{deckInfo.icon}</div>
        </div>

        <h2 className="font-display" style={{ fontSize: "clamp(20px, 5vw, 28px)", lineHeight: 1.25, margin: "0 0 6px", letterSpacing: "-0.01em", color: T.text }}>
          {exercise.q}
        </h2>
      </article>

      <div style={{ display: "grid", gap: 10, marginBottom: 16 }}>
        {shuffled.options.map((opt, i) => {
          const isSelected = selected === i;
          const isTheCorrect = i === shuffled.correct;
          let borderColor = T.border;
          let bgColor = "transparent";
          let textColor = T.text;
          const prefix = String.fromCharCode(65 + i);

          if (answered) {
            if (isTheCorrect) {
              borderColor = T.accent;
              bgColor = `${T.accent}12`;
              textColor = T.accent;
            } else if (isSelected && !isTheCorrect) {
              borderColor = T.danger;
              bgColor = `${T.danger}12`;
              textColor = T.danger;
            } else {
              textColor = T.textSubtle;
            }
          }

          return (
            <button
              key={i}
              onClick={() => !answered && onAnswer(i)}
              disabled={answered}
              aria-label={`Opción ${prefix}: ${opt}`}
              style={{ padding: "14px 16px", minHeight: 56, border: `1px solid ${borderColor}`, background: bgColor, color: textColor, cursor: answered ? "default" : "pointer", textAlign: "left", display: "flex", alignItems: "center", gap: 12, fontFamily: "'DM Sans', system-ui, sans-serif", fontSize: 16 }}
            >
              <span className="font-mono" style={{ width: 28, height: 28, flexShrink: 0, border: `1px solid ${borderColor}`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 700 }} aria-hidden="true">
                {answered && isTheCorrect ? "✓" : answered && isSelected && !isTheCorrect ? "✗" : prefix}
              </span>
              <span style={{ flex: 1 }}>{opt}</span>
            </button>
          );
        })}
      </div>

      {answered && (
        <div style={{ border: `1px solid ${isCorrect ? T.accent : T.danger}50`, background: `${isCorrect ? T.accent : T.danger}08`, padding: 16, marginBottom: 16 }}>
          <div className="font-mono" style={{ fontSize: 11, letterSpacing: "0.18em", color: isCorrect ? T.accent : T.danger, marginBottom: 8 }}>
            {isCorrect ? "✓ CORRECTO" : "✗ INCORRECTO"}
          </div>
          <p style={{ fontSize: 15, lineHeight: 1.55, color: T.text, margin: 0 }}>
            {exercise.explanation}
          </p>
        </div>
      )}

      {answered ? (
        <button
          onClick={onNext}
          aria-label={idx + 1 >= total ? "Finalizar" : "Siguiente ejercicio"}
          style={{ width: "100%", padding: "16px", minHeight: 56, border: `1px solid ${T.accent}`, background: `${T.accent}12`, color: T.accent, cursor: "pointer", fontFamily: "'JetBrains Mono', monospace", fontSize: 13, letterSpacing: "0.16em", textTransform: "uppercase" }}
        >
          {idx + 1 >= total ? "Finalizar →" : "Siguiente →"}
        </button>
      ) : (
        <button
          onClick={onBack}
          aria-label="Salir"
          style={{ width: "100%", padding: "10px", minHeight: 40, border: "none", background: "transparent", color: T.textMuted, cursor: "pointer", fontFamily: "'JetBrains Mono', monospace", fontSize: 11, letterSpacing: "0.14em", textTransform: "uppercase" }}
        >
          ← salir
        </button>
      )}
    </div>
  );
}
