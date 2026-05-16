import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './styles/global.css'

// If opened directly in a browser (not Electron), show a clear message
// window.fileforge is injected by Electron's preload script — browsers don't have it
if (!window.fileforge && !navigator.userAgent.includes('Electron')) {
  document.body.innerHTML = `
    <div style="
      display:flex;flex-direction:column;align-items:center;justify-content:center;
      height:100vh;background:#0e0e0e;color:#e8e8e8;font-family:system-ui;gap:16px;
      text-align:center;padding:40px;
    ">
      <div style="font-size:48px">🖥</div>
      <div style="font-size:20px;font-weight:600">FileForge must run as a desktop app</div>
      <div style="font-size:14px;color:#606060;max-width:480px;line-height:1.6">
        You opened this in a web browser, but FileForge needs Electron to access your file system.<br><br>
        Close this browser tab and run the app from your terminal:
      </div>
      <div style="
        background:#1a1a1a;border:1px solid #333;border-radius:8px;
        padding:14px 24px;font-family:monospace;font-size:14px;color:#4f8ef7;
      ">npm run dev</div>
      <div style="font-size:12px;color:#404040">
        An Electron window will open automatically — use that, not the browser.
      </div>
    </div>
  `
} else {
  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  )
}
