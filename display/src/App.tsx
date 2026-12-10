// This file is the main file entry for everything in the website
// Root component: wires the router, global providers, and page routes together.

import { BrowserRouter, Route, Routes } from "react-router-dom";
import { ErrorBoundary } from "./components/feedback/ErrorBoundary";
import { RequireAuth } from "./components/auth/RequireAuth";
import { AuthProvider } from "./contexts/AuthProvider";
import { FlashProvider } from "./contexts/FlashProvider";
import { ThemeProvider } from "./contexts/ThemeProvider";
import AuthPage from "./pages/auth/AuthPage";
import HomePage from "./pages/home/HomePage";
import LoginPage from "./pages/login/LoginPage";
import NotFoundPage from "./pages/not-found/NotFoundPage";
import SettingsPage from "./pages/settings/SettingsPage";
import SignupPage from "./pages/signup/SignupPage";
import NotesPage from "./pages/notes/NotesPage";
import { Footer } from "./components/footer/Footer";

function App() {
  return (
    // Theme wraps the router so every page reads the same appearance.
    <ThemeProvider>
      <ErrorBoundary>
        {/* BrowserRouter keeps the address bar in sync with the active page. */}
        <BrowserRouter>
        {/* Auth wraps flash state so any page can read the user and show messages. */}
        <AuthProvider>
          <FlashProvider>
            <Routes>
              {/* Frontend paths mirror the original Flask page routes. */}
              <Route path="/" element={<HomePage />} />
              <Route path="/signup" element={<SignupPage />} />
              <Route path="/login" element={<LoginPage />} />
              {/* Account/settings are login-protected so only signed-in users see them. */}
              <Route path="/auth" element={<RequireAuth><AuthPage /></RequireAuth>} />
              <Route path="/settings" element={<RequireAuth><SettingsPage /></RequireAuth>} />
              {/* Notes lives on its own /notes page; login required. */}
              <Route path="/notes" element={<RequireAuth><NotesPage /></RequireAuth>} />
              {/* Unknown URLs render the 404 page instead of a blank screen. */}
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
            <Footer />
          </FlashProvider>
        </AuthProvider>
        </BrowserRouter>
      </ErrorBoundary>
    </ThemeProvider>
  );
}

export default App;
