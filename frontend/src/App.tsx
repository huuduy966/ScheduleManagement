import { BrowserRouter, Routes, Route } from 'react-router'
import { lazy, Suspense } from 'react'
import AppRoutes from './routes'
import { SessionProvider } from './features/auth/SessionProvider'
const DesignSystem = import.meta.env.DEV ? lazy(() => import('./pages/DesignSystemPage')) : null
export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        {DesignSystem && (
          <Route
            path="/design-system"
            element={
              <Suspense fallback="Đang mở…">
                <DesignSystem />
              </Suspense>
            }
          />
        )}
        <Route
          path="*"
          element={
            <SessionProvider>
              <AppRoutes />
            </SessionProvider>
          }
        />
      </Routes>
    </BrowserRouter>
  )
}
