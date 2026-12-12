import { useRoute } from './lib/router.js';
import Home from './pages/Home.jsx';
import Talk from './pages/Talk.jsx';
import Sign from './pages/Sign.jsx';
import Phrases from './pages/Phrases.jsx';
import Logo from './components/Logo.jsx';

const NAV = [
  { path: '/talk', label: 'Live conversation' },
  { path: '/sign', label: 'Text to sign' },
  { path: '/phrases', label: 'Phrases' },
];

const PAGES = { '/': Home, '/talk': Talk, '/sign': Sign, '/phrases': Phrases };

export default function App() {
  const route = useRoute();
  const Page = PAGES[route.path] || Home;

  return (
    <>
      <header className="topbar">
        <a href="#/" className="brand">
          <Logo /> Sanket
        </a>
        <nav className="nav" aria-label="Main">
          {NAV.map((n) => (
            <a key={n.path} href={`#${n.path}`} aria-current={route.path === n.path ? 'page' : undefined}>
              {n.label}
            </a>
          ))}
        </nav>
        <a href="#/phrases?sos=1" className="btn btn-sos">
          Emergency
        </a>
      </header>
      <main className="page">
        <Page query={route.query} />
      </main>
    </>
  );
}
