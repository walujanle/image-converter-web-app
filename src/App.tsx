import { ErrorBoundary } from "@/presentation/components/ErrorBoundary";
import { HomePage } from "@/presentation/pages/HomePage";

export function App() {
  return (
    <ErrorBoundary>
      <HomePage />
    </ErrorBoundary>
  );
}
