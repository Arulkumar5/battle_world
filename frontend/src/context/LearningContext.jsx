import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { STUDY_LESSONS } from '../data/studyLessons';
import { STRUCTURES } from '../data/structures';

const STORAGE_KEY = 'anatomy3d_state_v1';

const DEFAULT_STATE = {
  user: {
    name: 'Dr. Alex Rivera',
    role: 'Medical Student — Year 2',
    email: 'alex.rivera@anatomy3d.edu',
    isLoggedIn: false,
  },
  bookmarks: ['biceps-brachii', 'heart', 'femur', 'brain'],
  exploredIds: ['cranium', 'deltoid', 'biceps-brachii', 'pectoralis-major', 'heart', 'lungs', 'femur'],
  recentlyViewed: ['heart', 'biceps-brachii', 'femur', 'deltoid', 'lungs'],
  completedLessons: ['lesson-1'],
  quizHistory: [
    { date: 'Day 1', score: 60, total: 5, category: 'All Categories' },
    { date: 'Day 3', score: 75, total: 8, category: 'Identify the Muscle' },
    { date: 'Day 5', score: 80, total: 10, category: 'Identify the Bone' },
    { date: 'Today', score: 87, total: 15, category: 'All Categories' },
  ],
  settings: {
    highQuality3D: true,
    showGrid: true,
    autoRotate: false,
    defaultLabels: false,
    apiBaseUrl: '',
  },
};

const LearningContext = createContext(null);

export function LearningProvider({ children }) {
  const [state, setState] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        return { ...DEFAULT_STATE, ...JSON.parse(saved) };
      }
    } catch {
      // Fallback to default seed data
    }
    return DEFAULT_STATE;
  });

  const [toast, setToast] = useState(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors in restricted browsing modes
    }
  }, [state]);

  const showToast = useCallback((message, type = 'info') => {
    setToast({ message, type, id: Date.now() });
    setTimeout(() => {
      setToast((prev) => (prev && Date.now() - prev.id >= 2600 ? null : prev));
    }, 2700);
  }, []);

  const markExplored = useCallback((structureId) => {
    if (!structureId) return;
    setState((prev) => {
      const exploredIds = prev.exploredIds.includes(structureId)
        ? prev.exploredIds
        : [...prev.exploredIds, structureId];
      const recentlyViewed = [structureId, ...prev.recentlyViewed.filter((id) => id !== structureId)].slice(0, 8);
      return { ...prev, exploredIds, recentlyViewed };
    });
  }, []);

  const toggleBookmark = useCallback(
    (structureId, label) => {
      setState((prev) => {
        const exists = prev.bookmarks.includes(structureId);
        const bookmarks = exists
          ? prev.bookmarks.filter((id) => id !== structureId)
          : [structureId, ...prev.bookmarks];
        showToast(exists ? `Removed ${label || 'structure'} from bookmarks` : `Bookmarked ${label || 'structure'}`);
        return { ...prev, bookmarks };
      });
    },
    [showToast]
  );

  const isBookmarked = useCallback((structureId) => state.bookmarks.includes(structureId), [state.bookmarks]);

  const completeLesson = useCallback(
    (lessonId) => {
      setState((prev) => {
        if (prev.completedLessons.includes(lessonId)) return prev;
        showToast('Lesson marked as completed!');
        return { ...prev, completedLessons: [...prev.completedLessons, lessonId] };
      });
    },
    [showToast]
  );

  const recordQuizResult = useCallback((scorePercent, total, category) => {
    setState((prev) => {
      const entry = {
        date: `Attempt ${prev.quizHistory.length + 1}`,
        score: scorePercent,
        total,
        category,
      };
      return { ...prev, quizHistory: [...prev.quizHistory.slice(-7), entry] };
    });
  }, []);

  const updateSettings = useCallback((patch) => {
    setState((prev) => ({ ...prev, settings: { ...prev.settings, ...patch } }));
  }, []);

  const updateUser = useCallback((patch) => {
    setState((prev) => ({ ...prev, user: { ...prev.user, ...patch } }));
  }, []);

  const resetProgress = useCallback(() => {
    setState({
      ...DEFAULT_STATE,
      bookmarks: [],
      exploredIds: [],
      recentlyViewed: [],
      completedLessons: [],
      quizHistory: [],
    });
    showToast('Learning progress cleared');
  }, [showToast]);

  const restoreDemoData = useCallback(() => {
    setState(DEFAULT_STATE);
    showToast('Demo progress restored');
  }, [showToast]);

  const overallProgress = Math.min(
    100,
    Math.round(
      ((state.exploredIds.length / STRUCTURES.length) * 0.55 +
        (state.completedLessons.length / STUDY_LESSONS.length) * 0.45) *
        100
    )
  );

  const avgQuizScore = state.quizHistory.length
    ? Math.round(state.quizHistory.reduce((acc, q) => acc + q.score, 0) / state.quizHistory.length)
    : 0;

  return (
    <LearningContext.Provider
      value={{
        state,
        toast,
        showToast,
        authModalOpen,
        setAuthModalOpen,
        markExplored,
        toggleBookmark,
        isBookmarked,
        completeLesson,
        recordQuizResult,
        updateSettings,
        updateUser,
        resetProgress,
        restoreDemoData,
        overallProgress,
        avgQuizScore,
      }}
    >
      {children}
    </LearningContext.Provider>
  );
}

export function useLearning() {
  const ctx = useContext(LearningContext);
  if (!ctx) throw new Error('useLearning must be used inside LearningProvider');
  return ctx;
}
