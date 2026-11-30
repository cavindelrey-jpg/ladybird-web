import { BrowserRouter } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { InstitutionThemeProvider } from './context/InstitutionThemeContext';
import { ToastProvider } from './components/feedback/Toast';
import { ErrorBoundary } from './components/layout/ErrorBoundary';
import { AppRoutes } from './router';

function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <AuthProvider>
          <InstitutionThemeProvider>
            <ToastProvider>
              <AppRoutes />
            </ToastProvider>
          </InstitutionThemeProvider>
        </AuthProvider>
      </BrowserRouter>
    </ErrorBoundary>
  );
}

export default App;
