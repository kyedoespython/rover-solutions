// This file is the main file entry for everything in the website
// Root component: wires the router, global providers, and page routes together.

import { BrowserRouter, Route, Routes } from "react-router-dom";
import { ErrorBoundary } from "./components/feedback/ErrorBoundary";
import { RequireAuth } from "./components/auth/RequireAuth";
import { VoiceAssistantRobot } from "./components/navigation/VoiceAssistantRobot";
import { AuthProvider } from "./contexts/AuthProvider";
import { FlashProvider } from "./contexts/FlashProvider";
import { ThemeProvider } from "./contexts/ThemeProvider";
import { VoiceAssistantProvider } from "./contexts/VoiceAssistantProvider";
import AuthPage from "./pages/auth/AuthPage";
import ContactPage from "./pages/contact/ContactPage";
import HelpPage from "./pages/help/HelpPage";
import HomePage from "./pages/home/HomePage";
import LoginPage from "./pages/login/LoginPage";
import NotFoundPage from "./pages/not-found/NotFoundPage";
import SettingsPage from "./pages/settings/SettingsPage";
import SignupPage from "./pages/signup/SignupPage";
import ToolsPage from "./pages/tools/ToolsPage";
import WorldPage from "./pages/world/WorldPage";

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
              <VoiceAssistantProvider>
                <Routes>
                  {/* Frontend paths mirror the original Flask page routes. */}
                  <Route path="/" element={<HomePage />} />
                  <Route path="/tools" element={<ToolsPage />} />
                  <Route path="/festre" element={<ToolsPage />} />
                  <Route path="/contact" element={<ContactPage />} />
                  <Route path="/help" element={<HelpPage />} />
                  <Route path="/signup" element={<SignupPage />} />
                  <Route path="/login" element={<LoginPage />} />
                  {/* Account/settings are login-protected so only signed-in users see them. */}
                  <Route path="/auth" element={<RequireAuth><AuthPage /></RequireAuth>} />
                  <Route path="/settings" element={<RequireAuth><SettingsPage /></RequireAuth>} />
                  <Route path="/world" element={<RequireAuth><WorldPage /></RequireAuth>} />
                  {/* Unknown URLs render the 404 page instead of a blank screen. */}
                  <Route path="*" element={<NotFoundPage />} />
                </Routes>
                {/* Floating voice assistant shown on every page. */}
                <VoiceAssistantRobot />
              </VoiceAssistantProvider>
            </FlashProvider>
          </AuthProvider>
        </BrowserRouter>
      </ErrorBoundary>
    </ThemeProvider>
  );
}

export default App;
