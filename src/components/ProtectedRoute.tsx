import { Navigate, useLocation } from 'react-router-dom';
import { useApp } from '@/src/context/AppContext';
import type { ReactNode } from 'react';

export function ProtectedRoute({
  children,
  requireAdmin = false,
}: {
  children: ReactNode;
  requireAdmin?: boolean;
}) {
  const { authReady, user, isAdmin } = useApp();
  const location = useLocation();

  if (!authReady) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="text-sm text-slate-500">Checking account access...</div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/auth" state={{ from: location.pathname + location.search }} replace />;
  }

  if (requireAdmin && !isAdmin) {
    return (
      <div className="max-w-lg mx-auto px-4 py-20 text-center">
        <h1 className="font-display text-2xl font-semibold text-slate-900">
          Administrator access required
        </h1>
        <p className="mt-3 text-sm text-slate-600">
          This area is restricted to authorized CampusKart administrators.
        </p>
      </div>
    );
  }

  return <>{children}</>;
}

export function ToastBanner() {
  const { toast, clearToast } = useApp();
  if (!toast) return null;

  const palette =
    toast.type === 'error'
      ? 'bg-red-900 text-white'
      : toast.type === 'info'
      ? 'bg-slate-900 text-white'
      : 'bg-[#14532D] text-white';

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 w-full max-w-md pointer-events-none"
    >
      <div className={`${palette} rounded-xl px-4 py-3 shadow-lg flex items-center justify-between gap-4 pointer-events-auto`}>
        <span className="text-sm font-medium">{toast.message}</span>
        <button
          type="button"
          onClick={clearToast}
          className="text-xs underline opacity-85 hover:opacity-100 whitespace-nowrap shrink-0 cursor-pointer"
        >
          Dismiss
        </button>
      </div>
    </div>
  );
}
