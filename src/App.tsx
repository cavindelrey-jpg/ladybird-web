import { BrowserRouter } from "react-router-dom";
import { SignInModal } from "./components/auth/SignInModal";
import { ErrorBoundary } from "./components/layout/ErrorBoundary";
import { AuthProvider } from "./context/AuthContext";
import { OfflineProvider } from "./context/OfflineContext";
import { AppRoutes } from "./router";

function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <OfflineProvider>
          <BrowserRouter>
            <AppRoutes />
            <SignInModal />
          </BrowserRouter>
        </OfflineProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}

export default App;
