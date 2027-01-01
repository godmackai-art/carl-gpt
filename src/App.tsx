import { Loader2 } from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ToastProvider } from './components/ToastContext';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { RouterProvider, useRouter } from './contexts/RouterContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { AdminPage } from './pages/AdminPage';
import { ArtifactsPage } from './pages/ArtifactsPage';
import { AssistantsPage } from './pages/AssistantsPage';
import { ForgotPasswordPage, LoginPage, RegisterPage } from './pages/AuthPages';
import { BillingPage } from './pages/BillingPage';
import { ChatPage } from './pages/ChatPage';
import { CodingPage } from './pages/CodingPage';
import { ImagesPage } from './pages/ImagesPage';
import { LandingPage } from './pages/LandingPage';
import { PrivacyPage, TermsPage } from './pages/LegalPages';
import { PricingPage } from './pages/PricingPage';
import { ProjectsPage } from './pages/ProjectsPage';
import { ResearchPage } from './pages/ResearchPage';
import { SettingsPage } from './pages/SettingsPage';
import { SharedViewPage } from './pages/SharedViewPage';
import { TasksPage } from './pages/TasksPage';
import { VoicePage } from './pages/VoicePage';

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { firebaseUser, authReady } = useAuth();
  const { navigate } = useRouter();

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white dark:bg-[#101010]">
        <Loader2 className="w-6 h-6 animate-spin text-[#E53935]" />
      </div>
    );
  }

  if (!firebaseUser) {
    navigate('/login', { replace: true });
    return null;
  }

  return <>{children}</>;
}

function AppRoutes() {
  const { path } = useRouter();

  if (path.startsWith('/shared/')) {
    const token = path.slice('/shared/'.length).split('/')[0];
    return <SharedViewPage token={token} />;
  }

  switch (path) {
    case '/':
      return <ChatPage />;
    case '/landing':
      return <LandingPage />;
    case '/login':
      return <LoginPage />;
    case '/register':
      return <RegisterPage />;
    case '/forgot-password':
      return <ForgotPasswordPage />;
    case '/pricing':
      return <PricingPage />;
    case '/privacy':
      return <PrivacyPage />;
    case '/terms':
      return <TermsPage />;
    case '/chat':
      return <ChatPage />;
    case '/images':
      return (
        <ProtectedRoute>
          <ImagesPage />
        </ProtectedRoute>
      );
    case '/projects':
      return (
        <ProtectedRoute>
          <ProjectsPage />
        </ProtectedRoute>
      );
    case '/voice':
      return (
        <ProtectedRoute>
          <VoicePage />
        </ProtectedRoute>
      );
    case '/settings':
      return (
        <ProtectedRoute>
          <SettingsPage />
        </ProtectedRoute>
      );
    case '/billing':
      return (
        <ProtectedRoute>
          <BillingPage />
        </ProtectedRoute>
      );
    case '/research':
      return (
        <ProtectedRoute>
          <ResearchPage />
        </ProtectedRoute>
      );
    case '/coding':
      return (
        <ProtectedRoute>
          <CodingPage />
        </ProtectedRoute>
      );
    case '/assistants':
      return (
        <ProtectedRoute>
          <AssistantsPage />
        </ProtectedRoute>
      );
    case '/tasks':
      return (
        <ProtectedRoute>
          <TasksPage />
        </ProtectedRoute>
      );
    case '/artifacts':
      return (
        <ProtectedRoute>
          <ArtifactsPage />
        </ProtectedRoute>
      );
    case '/admin':
      return (
        <ProtectedRoute>
          <AdminPage />
        </ProtectedRoute>
      );
    default:
      return <ChatPage />;
  }
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <ToastProvider>
          <RouterProvider>
            <AuthProvider>
              <AppRoutes />
            </AuthProvider>
          </RouterProvider>
        </ToastProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
