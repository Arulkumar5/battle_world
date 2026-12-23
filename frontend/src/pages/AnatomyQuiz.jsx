import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Award,
  Box,
  CheckCircle2,
  ClipboardCheck,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import { QUIZ_CATEGORIES, QUIZ_QUESTIONS } from '../data/quizQuestions';
import { useLearning } from '../context/LearningContext';

const LETTERS = ['A', 'B', 'C', 'D'];

export default function AnatomyQuiz() {
  const { recordQuizResult } = useLearning();
  const [category, setCategory] = useState('all');
  const [started, setStarted] = useState(false);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [selectedOption, setSelectedOption] = useState(null);
  const [submitted, setSubmitted] = useState(false);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);
  const [answersLog, setAnswersLog] = useState([]);

  const pool = useMemo(() => {
    if (category === 'all') return QUIZ_QUESTIONS;
    return QUIZ_QUESTIONS.filter((q) => q.category === category);
  }, [category]);

  const current = pool[currentIdx];

  const startQuiz = (catId = category) => {
    setCategory(catId);
    setStarted(true);
    setCurrentIdx(0);
    setSelectedOption(null);
    setSubmitted(false);
    setScore(0);
    setFinished(false);
    setAnswersLog([]);
  };

  const handleSubmit = () => {
    if (selectedOption === null || submitted) return;
    const isCorrect = selectedOption === current.correctIndex;
    setSubmitted(true);
    if (isCorrect) setScore((s) => s + 1);
    setAnswersLog((prev) => [...prev, { question: current, selectedOption, isCorrect }]);
  };

  const handleNext = () => {
    if (currentIdx + 1 >= pool.length) {
      const finalPct = Math.round((score / pool.length) * 100);
      const label = QUIZ_CATEGORIES.find((c) => c.id === category)?.label || 'Anatomy Quiz';
      recordQuizResult(finalPct, pool.length, label);
      setFinished(true);
    } else {
      setCurrentIdx((i) => i + 1);
      setSelectedOption(null);
      setSubmitted(false);
    }
  };

  const pct = pool.length ? Math.round((score / pool.length) * 100) : 0;

  return (
    <div className="quiz-wrap">
      <div className="page-header">
        <div>
          <span className="badge" style={{ marginBottom: 8 }}>
            <ClipboardCheck size={12} /> Active Recall Practice
          </span>
          <h1>Interactive Anatomy Quiz</h1>
          <p>
            Test your knowledge using sample educational questions across muscles, bones, organs, and structure-function matching. Scores save automatically to your dashboard.
          </p>
        </div>
      </div>

      {/* Category Setup Screen */}
      {!started && (
        <div className="glass-card quiz-card">
          <h2 style={{ fontSize: '1.35rem', marginBottom: 8 }}>Choose a Quiz Category</h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginBottom: 20 }}>
            Each quiz delivers immediate explanatory feedback and links directly to the corresponding 3D structure.
          </p>

          <div className="cards-grid-2" style={{ marginBottom: 24 }}>
            {QUIZ_CATEGORIES.map((cat) => {
              const count =
                cat.id === 'all'
                  ? QUIZ_QUESTIONS.length
                  : QUIZ_QUESTIONS.filter((q) => q.category === cat.id).length;
              return (
                <button
                  key={cat.id}
                  className={`list-row ${category === cat.id ? 'active' : ''}`}
                  style={{
                    borderColor: category === cat.id ? 'var(--cyan-400)' : undefined,
                    background: category === cat.id ? 'rgba(6, 182, 212, 0.14)' : undefined,
                    textAlign: 'left',
                    padding: 16,
                  }}
                  onClick={() => setCategory(cat.id)}
                >
                  <div>
                    <div style={{ fontWeight: 600, fontSize: '0.96rem' }}>{cat.label}</div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                      {count} multiple-choice questions
                    </div>
                  </div>
                  <span className={`badge ${category === cat.id ? '' : 'muted'}`}>{count} Qs</span>
                </button>
              );
            })}
          </div>

          <button className="btn btn-primary btn-lg" style={{ width: '100%' }} onClick={() => startQuiz(category)}>
            Start Quiz ({pool.length} Questions) <ArrowRight size={17} />
          </button>
        </div>
      )}

      {/* Active Question View */}
      {started && !finished && current && (
        <div className="glass-card quiz-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
            <span className="badge">
              Question {currentIdx + 1} of {pool.length}
            </span>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
              <span className="badge blue" style={{ textTransform: 'capitalize' }}>
                {current.category}
              </span>
              <span className="mono" style={{ fontSize: '0.84rem', color: 'var(--cyan-300)', fontWeight: 600 }}>
                Score: {score}/{currentIdx + (submitted ? 1 : 0)}
              </span>
            </div>
          </div>

          <div className="progress-track" style={{ marginBottom: 22 }}>
            <div
              className="progress-fill"
              style={{ width: `${((currentIdx + (submitted ? 1 : 0)) / pool.length) * 100}%` }}
            />
          </div>

          <h2 style={{ fontSize: '1.28rem', lineHeight: 1.4 }}>{current.prompt}</h2>

          <div className="quiz-options">
            {current.options.map((opt, idx) => {
              const isSelected = selectedOption === idx;
              const isCorrect = idx === current.correctIndex;
              let cls = 'quiz-option';
              if (submitted) {
                if (isCorrect) cls += ' correct';
                else if (isSelected) cls += ' wrong';
              } else if (isSelected) {
                cls += ' selected';
              }
              return (
                <button
                  key={opt}
                  className={cls}
                  disabled={submitted}
                  onClick={() => setSelectedOption(idx)}
                >
                  <span className="quiz-letter">{LETTERS[idx]}</span>
                  <span style={{ flex: 1 }}>{opt}</span>
                  {submitted && isCorrect && <CheckCircle2 size={18} color="#34d399" />}
                  {submitted && isSelected && !isCorrect && <XCircle size={18} color="#fb7185" />}
                </button>
              );
            })}
          </div>

          {submitted && (
            <div
              className="notice-box"
              style={{
                marginBottom: 18,
                borderColor:
                  selectedOption === current.correctIndex ? 'rgba(52, 211, 153, 0.4)' : 'rgba(251, 113, 133, 0.4)',
                background:
                  selectedOption === current.correctIndex ? 'rgba(16, 185, 129, 0.1)' : 'rgba(244, 63, 94, 0.1)',
                color: 'var(--text-primary)',
              }}
            >
              <strong style={{ display: 'block', marginBottom: 4 }}>
                {selectedOption === current.correctIndex ? 'Correct!' : 'Incorrect — Review Explanation'}
              </strong>
              <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', marginBottom: 8 }}>
                {current.explanation}
              </p>
              {current.structureId && (
                <Link
                  to={`/viewer?structure=${current.structureId}`}
                  style={{ color: 'var(--cyan-300)', fontSize: '0.82rem', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 5 }}
                >
                  <Box size={13} /> Inspect structure in 3D Viewer
                </Link>
              )}
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
            <button className="btn btn-ghost btn-sm" onClick={() => setStarted(false)}>
              Change Category
            </button>
            {!submitted ? (
              <button
                className="btn btn-primary"
                disabled={selectedOption === null}
                onClick={handleSubmit}
              >
                Submit Answer
              </button>
            ) : (
              <button className="btn btn-primary" onClick={handleNext}>
                {currentIdx + 1 >= pool.length ? 'View Final Score' : 'Next Question'} <ArrowRight size={15} />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Final Score Screen */}
      {finished && (
        <div className="glass-card quiz-card">
          <div style={{ textAlign: 'center', marginBottom: 24 }}>
            <div
              className="stat-icon"
              style={{ width: 64, height: 64, borderRadius: 18, margin: '0 auto 14px' }}
            >
              <Award size={32} />
            </div>
            <span className="badge success" style={{ marginBottom: 8 }}>Quiz Complete</span>
            <h2 style={{ fontSize: '2.2rem', marginBottom: 6 }}>
              {score} / {pool.length} ({pct}%)
            </h2>
            <p style={{ color: 'var(--text-secondary)' }}>
              {pct >= 80
                ? 'Outstanding mastery! You have a strong command of these anatomical structures.'
                : pct >= 55
                  ? 'Solid effort! Review the missed structures inside the 3D Anatomy Viewer and try again.'
                  : 'Good warm-up! Use Study Mode and Layer Exploration to reinforce spatial relationships.'}
            </p>
          </div>

          <div className="list-stack" style={{ marginBottom: 24 }}>
            {answersLog.map((item, i) => (
              <div key={item.question.id} className="list-row" style={{ alignItems: 'flex-start' }}>
                <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                  {item.isCorrect ? (
                    <CheckCircle2 size={18} color="#34d399" style={{ marginTop: 2, flexShrink: 0 }} />
                  ) : (
                    <XCircle size={18} color="#fb7185" style={{ marginTop: 2, flexShrink: 0 }} />
                  )}
                  <div>
                    <div style={{ fontSize: '0.88rem', fontWeight: 600 }}>
                      Q{i + 1}. {item.question.prompt}
                    </div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: 2 }}>
                      Correct answer: <strong>{item.question.options[item.question.correctIndex]}</strong>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <button className="btn btn-primary" style={{ flex: 1 }} onClick={() => startQuiz(category)}>
              <RotateCcw size={16} /> Restart Quiz
            </button>
            <button className="btn btn-secondary" style={{ flex: 1 }} onClick={() => setStarted(false)}>
              Choose Another Category
            </button>
            <Link to="/dashboard" className="btn btn-ghost">
              Back to Dashboard
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
