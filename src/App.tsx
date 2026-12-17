import { lazy, Suspense } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { Layout } from './components/Layout'
import { ReferenceDataProvider } from './data/ReferenceDataProvider'
import { LanguageProvider } from './i18n/LanguageContext'
import { ROUTES } from './navigation'
import { AssistantPage } from './pages/AssistantPage'
import { CalculatorPage } from './pages/CalculatorPage'
import { ComingSoonPage } from './pages/ComingSoonPage'
import { DashboardPage } from './pages/DashboardPage'
import { EquipmentPage } from './pages/EquipmentPage'
import { FeedbackPage } from './pages/FeedbackPage'
import { FinancePage } from './pages/FinancePage'
import { NotFoundPage } from './pages/NotFoundPage'
import { QuotesPage } from './pages/QuotesPage'
import { ReportPage } from './pages/ReportPage'
import { RulesPage } from './pages/RulesPage'
import { SitePage } from './pages/SitePage'

// Admin (with the full Supabase library) is downloaded only when someone opens /admin.
const AdminPage = lazy(() => import('./admin/AdminPage'))

/*
  Page map. Sections that are not built yet show an honest
  "coming in phase N" page (see src/navigation.ts).
*/
export default function App() {
  return (
    <LanguageProvider>
      <ReferenceDataProvider>
      <BrowserRouter>
        <Routes>
          <Route
            path="admin"
            element={
              <Suspense fallback={<p className="p-6">Loading…</p>}>
                <AdminPage />
              </Suspense>
            }
          />
          <Route element={<Layout />}>
            <Route index element={<DashboardPage />} />
            {ROUTES.map((section) => (
              <Route
                key={section.id}
                path={section.path.slice(1)}
                element={
                  section.id === 'calculator' ? (
                    <CalculatorPage />
                  ) : section.id === 'quotes' ? (
                    <QuotesPage />
                  ) : section.id === 'finance' ? (
                    <FinancePage />
                  ) : section.id === 'equipment' ? (
                    <EquipmentPage />
                  ) : section.id === 'rules' ? (
                    <RulesPage />
                  ) : section.id === 'assistant' ? (
                    <AssistantPage />
                  ) : section.id === 'feedback' ? (
                    <FeedbackPage />
                  ) : section.id === 'site' ? (
                    <SitePage />
                  ) : section.id === 'report' ? (
                    <ReportPage />
                  ) : (
                    <ComingSoonPage section={section} />
                  )
                }
              />
            ))}
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
      </BrowserRouter>
      </ReferenceDataProvider>
    </LanguageProvider>
  )
}
