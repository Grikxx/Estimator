import React from 'react'
import {createRoot} from 'react-dom/client'
import App from './marg/App.jsx'
import ErrorBoundary from './marg/ErrorBoundary.jsx'
import './marg/classic.css'
createRoot(document.getElementById('root')).render(<ErrorBoundary><App /></ErrorBoundary>)
