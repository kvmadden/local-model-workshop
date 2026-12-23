import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.tsx'
import { Showcase } from './showcase/Showcase.tsx'
import './index.css'

// `?showcase=1` opens the recorded side-by-side comparison instead of the workshop tabs.
const showcase = new URLSearchParams(window.location.search).get('showcase') === '1'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {showcase ? <Showcase /> : <App initialTab="wizard" />}
  </React.StrictMode>,
)
