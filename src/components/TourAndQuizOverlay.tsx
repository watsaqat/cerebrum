import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  Compass,
  Lightbulb,
  RotateCcw,
  Stethoscope,
  X,
  XCircle,
} from 'lucide-react';
import type { QuizQuestion } from '../types/brain';
import { getStructureById, STRUCTURES_BY_ID } from '../data/neuroanatomy';
import { GUIDED_TOURS, QUIZ_QUESTIONS } from '../data/toursAndQuiz';

export interface TourAndQuizOverlayProps {
  activeTourId: string | null;
  activeTourStopIndex: number;
  quizActive: boolean;
  selectedStructureId: string | null;
  onTourStopChange: (stopIndex: number) => void;
  onExitTour: () => void;
  onExitQuiz: () => void;
  onPrepareQuizQuestion: (question: QuizQuestion) => void;
}

function idsMatch(clickedId: string, targetId: string): boolean {
  if (clickedId === targetId) return true;
  const targetHasSide = /^(lh_|rh_|left_|right_)/.test(targetId);
  const clickedHasSide = /^(lh_|rh_|left_|right_)/.test(clickedId);
  // Respect explicit laterality (e.g. left_cerebellum vs right_cerebellum) when both specify a side
  if (targetHasSide && clickedHasSide) return false;
  const normA = clickedId.replace(/^(lh_|rh_|left_|right_)/, '');
  const normB = targetId.replace(/^(lh_|rh_|left_|right_)/, '');
  return normA === normB;
}

export const TourAndQuizOverlay: React.FC<TourAndQuizOverlayProps> = ({
  activeTourId,
  activeTourStopIndex,
  quizActive,
  selectedStructureId,
  onTourStopChange,
  onExitTour,
  onExitQuiz,
  onPrepareQuizQuestion,
}) => {
  const [qIndex, setQIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [showHint, setShowHint] = useState(false);
  const [feedback, setFeedback] = useState<'idle' | 'correct' | 'wrong'>('idle');
  const [wrongName, setWrongName] = useState<string | null>(null);
  const [finished, setFinished] = useState(false);
  const [attemptsOnCurrent, setAttemptsOnCurrent] = useState(0);

  // Track selection at the moment a question activates so stale selections do not trigger instant grading
  const baselineSelectionRef = useRef<string | null>(null);
  const lastHandledRef = useRef<string | null>(null);

  const activeTour = useMemo(
    () =>
      activeTourId
        ? GUIDED_TOURS.find((t) => t.id === activeTourId) ?? null
        : null,
    [activeTourId],
  );

  const currentQuestion = QUIZ_QUESTIONS[qIndex] ?? null;

  // Initialize / reset quiz on activation
  useEffect(() => {
    if (quizActive) {
      setQIndex(0);
      setScore(0);
      setShowHint(false);
      setFeedback('idle');
      setWrongName(null);
      setFinished(false);
      setAttemptsOnCurrent(0);
      baselineSelectionRef.current = selectedStructureId;
      lastHandledRef.current = null;
      if (QUIZ_QUESTIONS[0]) {
        onPrepareQuizQuestion(QUIZ_QUESTIONS[0]);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quizActive]);

  // Evaluate 3D click selection during active quiz question
  useEffect(() => {
    if (!quizActive || finished || !currentQuestion) return;
    if (!selectedStructureId) return;
    if (feedback === 'correct') return;
    if (selectedStructureId === baselineSelectionRef.current) return;
    if (selectedStructureId === lastHandledRef.current) return;

    lastHandledRef.current = selectedStructureId;

    if (idsMatch(selectedStructureId, currentQuestion.targetStructureId)) {
      setFeedback('correct');
      setWrongName(null);
      if (attemptsOnCurrent === 0) {
        setScore((s) => s + 1);
      }
    } else {
      const stripped = selectedStructureId.replace(
        /^(lh_|rh_|left_|right_)/,
        '',
      );
      const st =
        getStructureById(selectedStructureId) ??
        getStructureById(stripped) ??
        STRUCTURES_BY_ID[stripped];
      setFeedback('wrong');
      setWrongName(st?.name ?? selectedStructureId.replace(/_/g, ' '));
      setAttemptsOnCurrent((a) => a + 1);
    }
  }, [
    quizActive,
    finished,
    currentQuestion,
    selectedStructureId,
    feedback,
    attemptsOnCurrent,
  ]);

  const advanceQuestion = () => {
    const nextIdx = qIndex + 1;
    if (nextIdx >= QUIZ_QUESTIONS.length) {
      setFinished(true);
      return;
    }
    setQIndex(nextIdx);
    setShowHint(false);
    setFeedback('idle');
    setWrongName(null);
    setAttemptsOnCurrent(0);
    baselineSelectionRef.current = selectedStructureId;
    lastHandledRef.current = null;
    onPrepareQuizQuestion(QUIZ_QUESTIONS[nextIdx]);
  };

  const restartQuiz = () => {
    setQIndex(0);
    setScore(0);
    setShowHint(false);
    setFeedback('idle');
    setWrongName(null);
    setFinished(false);
    setAttemptsOnCurrent(0);
    baselineSelectionRef.current = selectedStructureId;
    lastHandledRef.current = null;
    if (QUIZ_QUESTIONS[0]) {
      onPrepareQuizQuestion(QUIZ_QUESTIONS[0]);
    }
  };

  // Guided Tour Card
  if (activeTour && !quizActive) {
    const safeIdx = Math.min(
      Math.max(0, activeTourStopIndex),
      activeTour.stops.length - 1,
    );
    const stop = activeTour.stops[safeIdx];
    const isLast = safeIdx >= activeTour.stops.length - 1;

    return (
      <section
        className="hud-layer glass-panel-elevated animate-hud-in"
        aria-label="Guided tour narration"
        style={{
          position: 'fixed',
          bottom: 18,
          left: '50%',
          transform: 'translateX(-50%)',
          zIndex: 28,
          width: 472,
          maxWidth: 'calc(100vw - 32px)',
          padding: '13px 15px',
          display: 'flex',
          flexDirection: 'column',
          gap: 9,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: 10,
          }}
        >
          <div style={{ minWidth: 0 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                marginBottom: 2,
              }}
            >
              <Compass size={12} style={{ color: 'var(--accent-cyan)' }} />
              <span
                className="eyebrow"
                style={{ fontSize: 9.5, color: 'var(--accent-cyan)' }}
              >
                {activeTour.title} · Stop {safeIdx + 1} /{' '}
                {activeTour.stops.length}
              </span>
            </div>
            <h3
              style={{
                margin: 0,
                fontSize: 14.5,
                fontWeight: 600,
                color: 'var(--text-primary)',
              }}
            >
              {stop.title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onExitTour}
            className="hud-btn"
            style={{ width: 24, height: 24, padding: 0, borderRadius: '50%' }}
            aria-label="Exit guided tour"
          >
            <X size={13} />
          </button>
        </div>

        <p
          style={{
            margin: 0,
            fontSize: 12,
            color: 'var(--text-secondary)',
            lineHeight: 1.5,
          }}
        >
          {stop.narration}
        </p>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            paddingTop: 4,
            borderTop: '1px solid rgba(148,197,255,0.1)',
          }}
        >
          <button
            type="button"
            onClick={() => onTourStopChange(Math.max(0, safeIdx - 1))}
            disabled={safeIdx === 0}
            className="hud-btn"
            style={{
              fontSize: 11.5,
              opacity: safeIdx === 0 ? 0.35 : 1,
              cursor: safeIdx === 0 ? 'not-allowed' : 'pointer',
            }}
          >
            <ArrowLeft size={13} /> Prev
          </button>

          {/* Progress Dots */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            {activeTour.stops.map((s, idx) => (
              <button
                key={s.title}
                type="button"
                onClick={() => onTourStopChange(idx)}
                title={`${idx + 1}. ${s.title}`}
                style={{
                  width: idx === safeIdx ? 18 : 6,
                  height: 6,
                  borderRadius: 99,
                  border: 'none',
                  padding: 0,
                  cursor: 'pointer',
                  background:
                    idx === safeIdx
                      ? 'var(--accent-cyan)'
                      : idx < safeIdx
                        ? 'rgba(92,225,230,0.45)'
                        : 'rgba(148,197,255,0.2)',
                  boxShadow:
                    idx === safeIdx ? '0 0 8px rgba(92,225,230,0.7)' : 'none',
                  transition: 'width 220ms ease, background 220ms ease',
                }}
              />
            ))}
          </div>

          <button
            type="button"
            onClick={() => (isLast ? onExitTour() : onTourStopChange(safeIdx + 1))}
            className="hud-btn hud-btn-primary"
            style={{ fontSize: 11.5, padding: '6px 12px' }}
          >
            <span>{isLast ? 'Finish' : 'Next'}</span>
            {!isLast && <ArrowRight size={13} />}
          </button>
        </div>
      </section>
    );
  }

  // Clinical / Locate Quiz Card
  if (quizActive && currentQuestion) {
    if (finished) {
      const pct = Math.round((score / QUIZ_QUESTIONS.length) * 100);
      return (
        <section
          className="hud-layer glass-panel-elevated animate-hud-in"
          aria-label="Quiz complete summary"
          style={{
            position: 'fixed',
            bottom: 18,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 28,
            width: 440,
            maxWidth: 'calc(100vw - 32px)',
            padding: '16px 18px',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 10,
            textAlign: 'center',
          }}
        >
          <Award size={28} style={{ color: '#fbbf24' }} />
          <div>
            <div className="eyebrow" style={{ fontSize: 10, color: '#fbbf24' }}>
              Rounds Complete
            </div>
            <h3 style={{ margin: '3px 0 0', fontSize: 18 }}>
              First-Try Accuracy: {score} / {QUIZ_QUESTIONS.length} ({pct}%)
            </h3>
          </div>
          <p
            style={{
              margin: 0,
              fontSize: 12,
              color: 'var(--text-secondary)',
            }}
          >
            Excellent diagnostic work navigating macro-to-molecular neuroanatomy.
          </p>
          <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
            <button
              type="button"
              onClick={restartQuiz}
              className="hud-btn hud-btn-primary"
              style={{ fontSize: 12, padding: '7px 14px' }}
            >
              <RotateCcw size={13} /> Retry Quiz
            </button>
            <button
              type="button"
              onClick={onExitQuiz}
              className="hud-btn"
              style={{ fontSize: 12, padding: '7px 14px' }}
            >
              Close
            </button>
          </div>
        </section>
      );
    }

    return (
      <section
        className="hud-layer glass-panel-elevated animate-hud-in"
        aria-label="Clinical neuroanatomy quiz"
        style={{
          position: 'fixed',
          bottom: 18,
          left: '50%',
          transform: 'translateX(-50%)',
          zIndex: 28,
          width: 478,
          maxWidth: 'calc(100vw - 32px)',
          padding: '13px 15px',
          display: 'flex',
          flexDirection: 'column',
          gap: 9,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
            <Stethoscope size={13} style={{ color: '#fbbf24' }} />
            <span className="eyebrow" style={{ fontSize: 9.5, color: '#fbbf24' }}>
              {currentQuestion.type === 'clinical'
                ? 'Clinical Case'
                : 'Locate Structure'}{' '}
              · {qIndex + 1}/{QUIZ_QUESTIONS.length}
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span
              className="font-mono-tabular"
              style={{
                padding: '2px 8px',
                borderRadius: 999,
                fontSize: 10,
                color: '#6ee7b7',
                background: 'rgba(52,211,153,0.12)',
                border: '1px solid rgba(52,211,153,0.34)',
              }}
            >
              Score {score}
            </span>
            <button
              type="button"
              onClick={onExitQuiz}
              className="hud-btn"
              style={{ width: 24, height: 24, padding: 0, borderRadius: '50%' }}
              aria-label="Exit quiz"
            >
              <X size={13} />
            </button>
          </div>
        </div>

        {currentQuestion.clinicalVignette && (
          <div
            style={{
              padding: '7px 10px',
              borderRadius: 'var(--radius-sm)',
              background: 'rgba(251,191,36,0.08)',
              border: '1px solid rgba(251,191,36,0.24)',
              fontSize: 11.5,
              color: '#fef3c7',
              lineHeight: 1.44,
            }}
          >
            {currentQuestion.clinicalVignette}
          </div>
        )}

        <div
          style={{
            fontSize: 13,
            fontWeight: 600,
            color: 'var(--text-primary)',
            lineHeight: 1.38,
          }}
        >
          {currentQuestion.prompt}
        </div>

        {showHint && (
          <div
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: 6,
              padding: '6px 9px',
              borderRadius: 'var(--radius-xs)',
              background: 'rgba(167,139,250,0.1)',
              border: '1px solid rgba(167,139,250,0.26)',
              fontSize: 11,
              color: '#e9d5ff',
            }}
          >
            <Lightbulb size={12} style={{ marginTop: 2, flexShrink: 0 }} />
            <span>{currentQuestion.hint}</span>
          </div>
        )}

        {feedback === 'correct' && (
          <div
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: 7,
              padding: '8px 10px',
              borderRadius: 'var(--radius-sm)',
              background: 'rgba(52,211,153,0.12)',
              border: '1px solid rgba(52,211,153,0.38)',
              fontSize: 11.5,
              color: '#d1fae5',
              lineHeight: 1.42,
            }}
          >
            <CheckCircle2
              size={14}
              style={{ color: '#34d399', marginTop: 1, flexShrink: 0 }}
            />
            <span>
              <strong>Correct!</strong> {currentQuestion.explanation}
            </span>
          </div>
        )}

        {feedback === 'wrong' && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 7,
              padding: '7px 10px',
              borderRadius: 'var(--radius-sm)',
              background: 'rgba(251,113,133,0.12)',
              border: '1px solid rgba(251,113,133,0.36)',
              fontSize: 11.5,
              color: '#ffe4e6',
            }}
          >
            <XCircle size={14} style={{ color: '#fb7185', flexShrink: 0 }} />
            <span>
              You selected <strong>{wrongName}</strong>. Try clicking another
              structure on the 3D model!
            </span>
          </div>
        )}

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            paddingTop: 4,
            borderTop: '1px solid rgba(148,197,255,0.1)',
          }}
        >
          <button
            type="button"
            onClick={() => setShowHint((v) => !v)}
            className="hud-btn"
            style={{ fontSize: 11 }}
          >
            <Lightbulb size={12} /> {showHint ? 'Hide Hint' : 'Hint'}
          </button>

          <div
            style={{
              fontSize: 10.5,
              color: 'var(--text-muted)',
            }}
          >
            {feedback === 'idle' ? 'Click the structure in 3D' : ''}
          </div>

          <button
            type="button"
            onClick={advanceQuestion}
            className={`hud-btn ${feedback === 'correct' ? 'hud-btn-primary' : ''}`}
            style={{ fontSize: 11.5, padding: '6px 12px' }}
          >
            <span>
              {qIndex + 1 >= QUIZ_QUESTIONS.length
                ? 'Finish'
                : feedback === 'correct'
                  ? 'Next Case'
                  : 'Skip'}
            </span>
            <ArrowRight size={13} />
          </button>
        </div>
      </section>
    );
  }

  return null;
};
