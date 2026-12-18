import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../../../src/styles/global.css'
import './playground.css'
import './v2/v2.css'
import { PlaygroundApp } from './PlaygroundApp'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PlaygroundApp />
  </StrictMode>,
)
