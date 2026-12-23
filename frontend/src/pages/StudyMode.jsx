import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Box,
  CheckCircle2,
  Circle,
  Clock,
  Sparkles,
} from 'lucide-react';
import { STUDY_LESSONS } from '../data/studyLessons';
import { useLearning } from '../context/LearningContext';

const TRACKS = ['All', 'Beginner Anatomy', 'Body Systems', 'Muscle Identification', 'Skeletal Structure'];

export default function StudyMode() {
  const { state, completeLesson } = useLearning();
  const [track, setTrack] = useState('All');
  const [activeId, setActiveId] = useState(STUDY_LESSONS[0].id);

  const filtered = useMemo(
    () => STUDY_LESSONS.filter((l) => track === 'All' || l.track === track),
    [track]
  );

  const activeLesson =
    STUDY_LESSONS.find((l) => l.id === activeId) || filtered[0] || STUDY_LESSONS[0];
  const isCompleted = state.completedLessons.includes(activeLesson.id);
  const progressPct = Math.round((state.completedLessons.length / STUDY_LESSONS.length) * 100);

  const activeIdx = STUDY_LESSONS.findIndex((l) => l.id === activeLesson.id);
  const nextLesson = STUDY_LESSONS[(activeIdx + 1) % STUDY_LESSONS.length];

  const handleCompleteAndNext = () => {
    completeLesson(activeLesson.id);
    if (nextLesson && nextLesson.id !== activeLesson.id) {
      setActiveId(nextLesson.id);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <span className="badge" style={{ marginBottom: 8 }}>
            <BookOpen size={12} /> Guided Curriculum
          </span>
          <h1>Study Mode</h1>
          <p>
            Follow structured lessons across beginner orientation, body systems, muscles, and skeletal landmarks with interactive 3D checkpoints.
          </p>
        </div>
        <div className="glass-card" style={{ padding: '12px 18px', minWidth: 230 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', marginBottom: 6 }}>
            <span style={{ color: 'var(--text-secondary)' }}>Lessons Completed</span>
            <strong className="mono" style={{ color: 'var(--cyan-300)' }}>
              {state.completedLessons.length}/{STUDY_LESSONS.length} ({progressPct}%)
            </strong>
          </div>
          <div className="progress-track">
            <div className="progress-fill" style={{ width: `${progressPct}%` }} />
          </div>
        </div>
      </div>

      {/* Track Filters */}
      <div className="filter-bar">
        {TRACKS.map((t) => (
          <button
            key={t}
            className={`chip ${track === t ? 'active' : ''}`}
            onClick={() => setTrack(t)}
          >
            {t}
          </button>
        ))}
      </div>

      <div className="study-layout">
        {/* Lesson List */}
        <div className="glass-card panel-card">
          <h3 style={{ fontSize: '0.96rem', marginBottom: 14 }}>Lesson Modules</h3>
          <div className="list-stack">
            {filtered.map((lesson) => {
              const done = state.completedLessons.includes(lesson.id);
              const active = activeLesson.id === lesson.id;
              return (
                <button
                  key={lesson.id}
                  className={`lesson-list-item ${active ? 'active' : ''}`}
                  onClick={() => setActiveId(lesson.id)}
                >
                  {done ? (
                    <CheckCircle2 size={18} color="#34d399" style={{ flexShrink: 0, marginTop: 2 }} />
                  ) : (
                    <Circle size={18} color="#64748b" style={{ flexShrink: 0, marginTop: 2 }} />
                  )}
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: 3 }}>
                      {lesson.title}
                    </div>
                    <div style={{ display: 'flex', gap: 8, fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                      <span>{lesson.track}</span>
                      <span>·</span>
                      <span>{lesson.duration}</span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Active Lesson Content */}
        <div className="glass-card" style={{ padding: 28 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <span className="badge">{activeLesson.track}</span>
              <span className="badge blue">{activeLesson.difficulty}</span>
              <span className="badge muted">
                <Clock size={11} /> {activeLesson.duration}
              </span>
            </div>
            {isCompleted && (
              <span className="badge success">
                <CheckCircle2 size={12} /> Completed
              </span>
            )}
          </div>

          <h2 style={{ fontSize: '1.65rem', marginBottom: 12 }}>{activeLesson.title}</h2>
          <p style={{ fontSize: '0.98rem', color: 'var(--text-secondary)', marginBottom: 24, lineHeight: 1.65 }}>
            {activeLesson.summary}
          </p>

          <div style={{ marginBottom: 26 }}>
            <h3 style={{ fontSize: '0.95rem', textTransform: 'uppercase', letterSpacing: '0.07em', color: 'var(--cyan-300)', marginBottom: 14, display: 'flex', alignItems: 'center', gap: 7 }}>
              <Sparkles size={14} /> High-Yield Key Takeaways
            </h3>
            <div className="list-stack">
              {activeLesson.keyPoints.map((pt, idx) => (
                <div key={idx} className="list-row" style={{ alignItems: 'flex-start', padding: '14px 16px' }}>
                  <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                    <span
                      className="mono"
                      style={{
                        fontSize: '0.76rem',
                        fontWeight: 700,
                        color: 'var(--cyan-300)',
                        background: 'rgba(34, 211, 238, 0.12)',
                        padding: '3px 8px',
                        borderRadius: 6,
                        flexShrink: 0,
                      }}
                    >
                      0{idx + 1}
                    </span>
                    <span style={{ fontSize: '0.92rem', lineHeight: 1.55 }}>{pt}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="notice-box" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 22 }}>
            <div>
              <strong style={{ color: 'var(--text-primary)' }}>Interactive 3D Checkpoint</strong>
              <p style={{ fontSize: '0.82rem' }}>
                Verify these anatomical relationships directly inside the 3D Anatomy Viewer.
              </p>
            </div>
            <Link
              to={`/viewer?system=${activeLesson.viewerTarget.system}&structure=${activeLesson.viewerTarget.structureId}`}
              className="btn btn-secondary btn-sm"
            >
              <Box size={14} /> Open in 3D Viewer
            </Link>
          </div>

          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <button
              className={`btn ${isCompleted ? 'btn-secondary' : 'btn-primary'}`}
              onClick={() => completeLesson(activeLesson.id)}
              disabled={isCompleted}
            >
              <CheckCircle2 size={16} />
              {isCompleted ? 'Lesson Completed' : 'Mark Lesson Complete'}
            </button>

            <button className="btn btn-primary" onClick={handleCompleteAndNext}>
              {isCompleted ? 'Next Lesson' : 'Complete & Next'} <ArrowRight size={16} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
