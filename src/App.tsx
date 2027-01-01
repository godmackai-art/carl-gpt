import { lazy, Suspense } from 'react';
import { Loader2 } from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { RouteSeo } from './components/RouteSeo';
import { ToastProvider } from './components/ToastContext';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { RouterProvider, useRouter } from './contexts/RouterContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { ChatPage } from './pages/ChatPage';

// Lazy-load secondary pages so the initial "/" chat interface stays fast and lightweight
const AdminPage = lazy(() => import('./pages/AdminPage').then((m) => ({ default: m.AdminPage })));
const ArtifactsPage = lazy(() =>
  import('./pages/ArtifactsPage').then((m) => ({ default: m.ArtifactsPage })),
);
const AssistantsPage = lazy(() =>
  import('./pages/AssistantsPage').then((m) => ({ default: m.AssistantsPage })),
);
const LoginPage = lazy(() => import('./pages/AuthPages').then((m) => ({ default: m.LoginPage })));
const RegisterPage = lazy(() =>
  import('./pages/AuthPages').then((m) => ({ default: m.RegisterPage })),
);
const ForgotPasswordPage = lazy(() =>
  import('./pages/AuthPages').then((m) => ({ default: m.ForgotPasswordPage })),
);
const BillingPage = lazy(() =>
  import('./pages/BillingPage').then((m) => ({ default: m.BillingPage })),
);
const CodingPage = lazy(() =>
  import('./pages/CodingPage').then((m) => ({ default: m.CodingPage })),
);
const ImagesPage = lazy(() =>
  import('./pages/ImagesPage').then((m) => ({ default: m.ImagesPage })),
);
const LandingPage = lazy(() =>
  import('./pages/LandingPage').then((m) => ({ default: m.LandingPage })),
);
const PrivacyPage = lazy(() =>
  import('./pages/LegalPages').then((m) => ({ default: m.PrivacyPage })),
);
const TermsPage = lazy(() =>
  import('./pages/LegalPages').then((m) => ({ default: m.TermsPage })),
);
const PricingPage = lazy(() =>
  import('./pages/PricingPage').then((m) => ({ default: m.PricingPage })),
);
const ProjectsPage = lazy(() =>
  import('./pages/ProjectsPage').then((m) => ({ default: m.ProjectsPage })),
);
const FeaturesPage = lazy(() =>
  import('./pages/PublicInfoPages').then((m) => ({ default: m.FeaturesPage })),
);
const AboutPage = lazy(() =>
  import('./pages/PublicInfoPages').then((m) => ({ default: m.AboutPage })),
);
const ResearchPage = lazy(() =>
  import('./pages/ResearchPage').then((m) => ({ default: m.ResearchPage })),
);
const SettingsPage = lazy(() =>
  import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })),
);
const SharedViewPage = lazy(() =>
  import('./pages/SharedViewPage').then((m) => ({ default: m.SharedViewPage })),
);
const TasksPage = lazy(() => import('./pages/TasksPage').then((m) => ({ default: m.TasksPage })));
const VoicePage = lazy(() => import('./pages/VoicePage').then((m) => ({ default: m.VoicePage })));

function PageFallback() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-white dark:bg-[#101010]">
      <Loader2 className="w-6 h-6 animate-spin text-[#E53935]" />
    </div>
  );
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { firebaseUser, authReady } = useAuth();
  const { navigate } = useRouter();

  if (!authReady) {
    return <PageFallback />;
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
    return (
      <Suspense fallback={<PageFallback />}>
        <SharedViewPage token={token} />
      </Suspense>
    );
  }

  const renderRoute = () => {
    switch (path) {
      case '/':
      case '/chat':
        return <ChatPage />;
      case '/landing':
        return <LandingPage />;
      case '/features':
        return <FeaturesPage />;
      case '/about':
        return <AboutPage />;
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
  };

  return (
    <>
      <RouteSeo />
      <Suspense fallback={<PageFallback />}>{renderRoute()}</Suspense>
    </>
  );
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
