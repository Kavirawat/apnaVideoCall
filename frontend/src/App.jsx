import "./App.css";

import { Suspense, lazy } from "react";
import { Navigate, Route, BrowserRouter as Router, Routes } from "react-router-dom";
import { AuthProvider } from "./contexts/AuthContext";

const LandingPage = lazy(() => import("./pages/landing"));
const Authentication = lazy(() => import("./pages/authentication"));
const VideoMeetComponent = lazy(() => import("./pages/VideoMeet"));
const HomeComponent = lazy(() => import("./pages/home"));
const History = lazy(() => import("./pages/history"));

function App() {
  return (
    <div className="App">
      <Router>
        <AuthProvider>
          <Suspense fallback={<div style={{ minHeight: '100dvh', background: 'var(--app-bg)' }} />}>
            <Routes>
              <Route path="/" element={<LandingPage />} />
              <Route path="/auth" element={<Authentication />} />
              <Route path="/home" element={<HomeComponent />} />
              <Route path="/history" element={<History />} />
              <Route path="/join/:meetingId" element={<HomeComponent />} />
              <Route path="/call/:meetingId" element={<VideoMeetComponent />} />
              <Route path="/:url" element={<Navigate to="/home" replace />} />
            </Routes>
          </Suspense>
        </AuthProvider>
      </Router>
    </div>
  );
}

export default App;
