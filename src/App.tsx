import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { Layout } from './components/Layout'
import { LanguageProvider } from './i18n/LanguageContext'
import { ROUTES } from './navigation'
import { CalculatorPage } from './pages/CalculatorPage'
import { ComingSoonPage } from './pages/ComingSoonPage'
import { DashboardPage } from './pages/DashboardPage'
import { FinancePage } from './pages/FinancePage'
import { NotFoundPage } from './pages/NotFoundPage'
import { QuotesPage } from './pages/QuotesPage'

/*
  Page map. Sections that are not built yet show an honest
  "coming in phase N" page (see src/navigation.ts).
*/
export default function App() {
  return (
    <LanguageProvider>
      <BrowserRouter>
        <Routes>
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
    </LanguageProvider>
  )
}
