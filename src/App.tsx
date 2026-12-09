import { BrowserRouter } from "react-router-dom";
import { SignInModal } from "./components/auth/SignInModal";
import { ErrorBoundary } from "./components/layout/ErrorBoundary";
import { AuthProvider } from "./context/AuthContext";
import { AppRoutes } from "./router";

function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <BrowserRouter>
          <AppRoutes />
          <SignInModal />
        </BrowserRouter>
      </AuthProvider>
    </ErrorBoundary>
  );
}

export default App;
