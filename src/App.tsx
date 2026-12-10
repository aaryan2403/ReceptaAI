import Landing from './components/Landing'
import PreloadGate from './components/PreloadGate'
import './App.css'
import './components/SeoPages.css'
import { useSeo } from './seo/useSeo'

function App() {
  useSeo()

  return (
    <PreloadGate>
      <div className="pageWrapper">
        <div className="pageContent">
          <Landing />
        </div>
      </div>
    </PreloadGate>
  )
}

export default App
