import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { adoptDeviceLanguage, applyLanguage, reloadOnLanguageChange } from './i18n'
import { listenForInstallPrompt } from './lib/useInstallPrompt'
import { showIconsOnceLoaded } from './lib/iconFont'
import { applyTheme, listenForSystemThemeChanges } from './lib/theme'
import { installBackNavigation } from './lib/backNavigation'

adoptDeviceLanguage()
applyLanguage()
reloadOnLanguageChange()
applyTheme()
void showIconsOnceLoaded()
listenForSystemThemeChanges()
listenForInstallPrompt()
installBackNavigation()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
