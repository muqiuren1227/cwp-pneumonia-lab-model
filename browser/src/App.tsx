import { useEffect, useState } from 'react';
import { Activity, Database, ShieldCheck } from 'lucide-react';
import modelJson from './data/model.json';
import referenceJson from './data/reference.json';
import type { ModelExport, ReferenceData } from './types';
import PatientRisk from './components/PatientRisk';
import QcPanel from './components/QcPanel';
import ModelSpec from './components/ModelSpec';

const model = modelJson as unknown as ModelExport;
const reference = referenceJson as unknown as ReferenceData;
type View = 'patient' | 'qc' | 'spec';

function viewFromHash(): View {
  if (window.location.hash === '#qc') return 'qc';
  if (window.location.hash === '#specification') return 'spec';
  return 'patient';
}

export default function App() {
  const [view, setView] = useState<View>(viewFromHash);
  useEffect(() => {
    const update = () => setView(viewFromHash());
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);

  function navigate(next: View) {
    const hash = next === 'qc' ? '#qc' : next === 'spec' ? '#specification' : '#patient';
    window.location.hash = hash;
    setView(next);
  }

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="header-inner">
          <button type="button" className="brand" onClick={() => navigate('patient')} aria-label="CWP pneumonia console home">
            <span className="brand-mark"><Activity size={18} /></span>
            <span><strong>CWP · PNEUMONIA · ML</strong><small>Risk &amp; Algorithm QC Console</small></span>
          </button>
          <nav className="main-nav" aria-label="Main navigation">
            <button type="button" className={view === 'patient' ? 'nav-item active' : 'nav-item'} onClick={() => navigate('patient')}><Activity size={15} />Patient risk</button>
            <button type="button" className={view === 'qc' ? 'nav-item active' : 'nav-item'} onClick={() => navigate('qc')}><ShieldCheck size={15} />QC panel</button>
            <button type="button" className={view === 'spec' ? 'nav-item active' : 'nav-item'} onClick={() => navigate('spec')}><Database size={15} />Model &amp; QC spec</button>
          </nav>
          <div className="locked-status"><span className="status-led" /><span>MODEL LOCKED</span><small>400 trees · 63 inputs</small></div>
        </div>
      </header>
      <div className="ticker" aria-label="Model deployment summary">
        <span>LIGHTGBM 4.6.0</span><span>CUTOFF 0.0602</span><span>NATIVE MISSING-VALUE BRANCHES</span><span>QC TOLERANCE |Δ| ≤ 1E−6</span><span>RESEARCH-USE DEPLOYMENT PROTOTYPE</span>
      </div>
      <main className="main-content">
        {view === 'patient' && <PatientRisk model={model} reference={reference} />}
        {view === 'qc' && <QcPanel model={model} reference={reference} />}
        {view === 'spec' && <ModelSpec model={model} reference={reference} />}
      </main>
      <footer className="app-footer">
        <span>CWP PNEUMONIA ML · LOCKED MODEL AND ALGORITHM QC</span>
        <span>RESEARCH USE ONLY — DEPLOYMENT PROTOTYPE ACCOMPANYING THE MANUSCRIPT.</span>
      </footer>
    </div>
  );
}
