import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import { LearningProvider, useLearning } from './context/LearningContext';
import AppLayout from './components/AppLayout';
import AuthModal from './components/AuthModal';

import Home from './pages/Home';
import Dashboard from './pages/Dashboard';
import AnatomyViewer from './pages/AnatomyViewer';
import MuscleLibrary from './pages/MuscleLibrary';
import BodySystems from './pages/BodySystems';
import LayerExploration from './pages/LayerExploration';
import AnatomyQuiz from './pages/AnatomyQuiz';
import Search from './pages/Search';
import AIAssistant from './pages/AIAssistant';
import Bookmarks from './pages/Bookmarks';
import StudyMode from './pages/StudyMode';
import Settings from './pages/Settings';

function AppShellRoutes() {
  const { toast } = useLearning();

  return (
    <>
      <Routes>
        <Route path="/" element={<Home />} />

        <Route
          path="/dashboard"
          element={
            <AppLayout>
              <Dashboard />
            </AppLayout>
          }
        />
        <Route
          path="/viewer"
          element={
            <AppLayout flush>
              <AnatomyViewer />
            </AppLayout>
          }
        />
        <Route
          path="/layers"
          element={
            <AppLayout flush>
              <LayerExploration />
            </AppLayout>
          }
        />
        <Route
          path="/systems"
          element={
            <AppLayout>
              <BodySystems />
            </AppLayout>
          }
        />
        <Route
          path="/muscles"
          element={
            <AppLayout>
              <MuscleLibrary />
            </AppLayout>
          }
        />
        <Route
          path="/search"
          element={
            <AppLayout>
              <Search />
            </AppLayout>
          }
        />
        <Route
          path="/quiz"
          element={
            <AppLayout>
              <AnatomyQuiz />
            </AppLayout>
          }
        />
        <Route
          path="/assistant"
          element={
            <AppLayout>
              <AIAssistant />
            </AppLayout>
          }
        />
        <Route
          path="/bookmarks"
          element={
            <AppLayout>
              <Bookmarks />
            </AppLayout>
          }
        />
        <Route
          path="/study"
          element={
            <AppLayout>
              <StudyMode />
            </AppLayout>
          }
        />
        <Route
          path="/settings"
          element={
            <AppLayout>
              <Settings />
            </AppLayout>
          }
        />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>

      <AuthModal />

      {toast && (
        <div className="toast" role="status">
          <CheckCircle2 size={16} color="#22d3ee" />
          <span>{toast.message}</span>
        </div>
      )}
    </>
  );
}

export default function App() {
  return (
    <LearningProvider>
      <BrowserRouter>
        <AppShellRoutes />
      </BrowserRouter>
    </LearningProvider>
  );
}
