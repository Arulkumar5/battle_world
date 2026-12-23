import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  ArcElement,
  CategoryScale,
  Chart as ChartJS,
  Filler,
  Legend,
  LineElement,
  LinearScale,
  PointElement,
  Tooltip,
} from 'chart.js';
import { Doughnut, Line } from 'react-chartjs-2';
import {
  ArrowRight,
  Bookmark,
  BookOpen,
  Box,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Compass,
  TrendingUp,
} from 'lucide-react';
import ProgressCard from '../components/ProgressCard';
import { useLearning } from '../context/LearningContext';
import { STRUCTURES, STRUCTURE_BY_ID } from '../data/structures';
import { STUDY_LESSONS } from '../data/studyLessons';
import { BODY_SYSTEMS } from '../data/bodySystems';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  ArcElement,
  Tooltip,
  Legend,
  Filler
);

export default function Dashboard() {
  const { state, overallProgress, avgQuizScore } = useLearning();

  const lineData = useMemo(() => {
    const labels = state.quizHistory.length ? state.quizHistory.map((q) => q.date) : ['Start'];
    const values = state.quizHistory.length ? state.quizHistory.map((q) => q.score) : [0];
    return {
      labels,
      datasets: [
        {
          label: 'Quiz Score (%)',
          data: values,
          borderColor: '#22d3ee',
          backgroundColor: 'rgba(34, 211, 238, 0.14)',
          pointBackgroundColor: '#67e8f9',
          pointBorderColor: '#040a18',
          pointBorderWidth: 2,
          pointRadius: 5,
          tension: 0.36,
          fill: true,
        },
      ],
    };
  }, [state.quizHistory]);

  const lineOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: '#0a162e',
        borderColor: 'rgba(34, 211, 238, 0.35)',
        borderWidth: 1,
        titleColor: '#f1f5f9',
        bodyColor: '#67e8f9',
      },
    },
    scales: {
      y: {
        min: 0,
        max: 100,
        grid: { color: 'rgba(148, 163, 184, 0.08)' },
        ticks: { color: '#94a3b8', callback: (v) => `${v}%` },
      },
      x: {
        grid: { display: false },
        ticks: { color: '#94a3b8' },
      },
    },
  };

  const doughnutData = useMemo(() => {
    const counts = BODY_SYSTEMS.map((sys) =>
      state.exploredIds.filter((id) => STRUCTURE_BY_ID[id]?.system === sys.id).length
    );
    const hasAny = counts.some((c) => c > 0);
    return {
      labels: BODY_SYSTEMS.map((s) => s.shortName),
      datasets: [
        {
          data: hasAny ? counts : [1, 1, 1, 1, 1, 1],
          backgroundColor: BODY_SYSTEMS.map((s) => s.color),
          borderColor: '#060e20',
          borderWidth: 3,
        },
      ],
    };
  }, [state.exploredIds]);

  const doughnutOptions = {
    responsive: true,
    maintainAspectRatio: false,
    cutout: '66%',
    plugins: {
      legend: {
        position: 'bottom',
        labels: { color: '#94a3b8', boxWidth: 10, padding: 12, font: { size: 11 } },
      },
    },
  };

  const recentItems = state.recentlyViewed
    .map((id) => STRUCTURE_BY_ID[id])
    .filter(Boolean)
    .slice(0, 5);

  const bookmarkedItems = state.bookmarks
    .map((id) => STRUCTURE_BY_ID[id])
    .filter(Boolean)
    .slice(0, 5);

  const recommended = STUDY_LESSONS.filter((l) => !state.completedLessons.includes(l.id)).slice(0, 3);

  return (
    <div>
      {/* Welcome Banner */}
      <div className="page-header">
        <div>
          <span className="badge" style={{ marginBottom: 8 }}>
            <span className="pulse-dot green" /> Active Study Session
          </span>
          <h1>Welcome back, {state.user.name.split(' ')[0]}</h1>
          <p>{state.user.role} · Track your 3D anatomy exploration, quiz scores, and guided study lessons.</p>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <Link to="/viewer" className="btn btn-primary">
            <Box size={16} /> Launch 3D Viewer
          </Link>
          <Link to="/quiz" className="btn btn-secondary">
            <ClipboardCheck size={16} /> Take Quiz
          </Link>
        </div>
      </div>

      {/* KPI Stats */}
      <div className="stats-grid">
        <ProgressCard
          icon={Compass}
          label="Structures Explored"
          value={`${state.exploredIds.length}/${STRUCTURES.length}`}
          sublabel="Interactive 3D meshes inspected"
          progress={(state.exploredIds.length / STRUCTURES.length) * 100}
          accentColor="#22d3ee"
        />
        <ProgressCard
          icon={TrendingUp}
          label="Learning Progress"
          value={`${overallProgress}%`}
          sublabel="Combined structures & lessons"
          progress={overallProgress}
          accentColor="#60a5fa"
        />
        <ProgressCard
          icon={BookOpen}
          label="Completed Lessons"
          value={`${state.completedLessons.length}/${STUDY_LESSONS.length}`}
          sublabel="Guided anatomy modules"
          progress={(state.completedLessons.length / STUDY_LESSONS.length) * 100}
          accentColor="#34d399"
        />
        <ProgressCard
          icon={ClipboardCheck}
          label="Avg Quiz Performance"
          value={`${avgQuizScore}%`}
          sublabel={`${state.quizHistory.length} quiz attempts logged`}
          progress={avgQuizScore}
          accentColor="#fbbf24"
        />
      </div>

      {/* Charts */}
      <div className="dashboard-grid-2">
        <div className="glass-card panel-card">
          <div className="panel-header">
            <div>
              <h3>Quiz Performance Trend</h3>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                LocalStorage prototype history across recent anatomy quizzes
              </p>
            </div>
            <Link to="/quiz" className="btn btn-ghost btn-sm">
              New Quiz <ArrowRight size={13} />
            </Link>
          </div>
          <div className="chart-box">
            <Line data={lineData} options={lineOptions} />
          </div>
        </div>

        <div className="glass-card panel-card">
          <div className="panel-header">
            <div>
              <h3>Explored by System</h3>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                Coverage across 6 body systems
              </p>
            </div>
          </div>
          <div className="chart-box">
            <Doughnut data={doughnutData} options={doughnutOptions} />
          </div>
        </div>
      </div>

      {/* Recently Viewed + Bookmarks */}
      <div className="dashboard-grid-equal">
        <div className="glass-card panel-card">
          <div className="panel-header">
            <h3 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Clock size={17} color="#22d3ee" /> Recently Viewed Structures
            </h3>
            <Link to="/search" className="btn btn-ghost btn-sm">
              Browse All
            </Link>
          </div>
          {recentItems.length === 0 ? (
            <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>
              Click any structure in the 3D Anatomy Viewer to populate your history.
            </p>
          ) : (
            <div className="list-stack">
              {recentItems.map((item) => (
                <Link
                  key={item.id}
                  to={`/viewer?system=${item.system}&structure=${item.id}`}
                  className="list-row"
                >
                  <div>
                    <div style={{ fontWeight: 600, fontSize: '0.92rem' }}>{item.name}</div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                      {item.category} · {item.region}
                    </div>
                  </div>
                  <ArrowRight size={15} color="#64748b" />
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="glass-card panel-card">
          <div className="panel-header">
            <h3 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Bookmark size={17} color="#60a5fa" /> Bookmarked Structures
            </h3>
            <Link to="/bookmarks" className="btn btn-ghost btn-sm">
              Manage ({state.bookmarks.length})
            </Link>
          </div>
          {bookmarkedItems.length === 0 ? (
            <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>
              Save high-yield structures while studying to access them here quickly.
            </p>
          ) : (
            <div className="list-stack">
              {bookmarkedItems.map((item) => (
                <Link
                  key={item.id}
                  to={`/viewer?system=${item.system}&structure=${item.id}`}
                  className="list-row"
                >
                  <div>
                    <div style={{ fontWeight: 600, fontSize: '0.92rem' }}>{item.name}</div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', textTransform: 'capitalize' }}>
                      {item.system} System · {item.category}
                    </div>
                  </div>
                  <span className="badge blue">Saved</span>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Recommended Lessons */}
      <div className="glass-card panel-card">
        <div className="panel-header">
          <div>
            <h3>Recommended Guided Lessons</h3>
            <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
              Continue your structured Study Mode pathway
            </p>
          </div>
          <Link to="/study" className="btn btn-secondary btn-sm">
            Open Study Mode <ArrowRight size={14} />
          </Link>
        </div>

        {recommended.length === 0 ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: 'var(--success)' }}>
            <CheckCircle2 size={20} />
            <strong>All guided lessons completed! Great work — challenge yourself with the Anatomy Quiz.</strong>
          </div>
        ) : (
          <div className="cards-grid-3">
            {recommended.map((lesson) => (
              <div key={lesson.id} className="list-row" style={{ flexDirection: 'column', alignItems: 'flex-start', padding: 16 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', gap: 8 }}>
                  <span className="badge">{lesson.track}</span>
                  <span className="mono" style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                    {lesson.duration}
                  </span>
                </div>
                <h4 style={{ fontSize: '0.98rem', marginTop: 6 }}>{lesson.title}</h4>
                <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>{lesson.summary}</p>
                <Link to="/study" className="btn btn-primary btn-sm" style={{ marginTop: 6 }}>
                  Start Lesson <ArrowRight size={13} />
                </Link>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
