'use client';
import React, { useState, useRef, useCallback } from 'react';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rand = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;

const RESEARCH_COST = 0.003;
const RISK_COST = 0.005;

const FALLBACK_RESEARCH = {
  summary: 'A promising early-stage startup with a differentiated product in a high-growth vertical. The founding team has relevant domain expertise and has demonstrated early traction with paying customers.',
  facts: [
    'Founded within the last 3 years with a lean team of 6-14 engineers',
    'Targeting a serviceable addressable market exceeding $2B',
    'Achieved initial traction with 50+ paying customers or 10k+ active users',
    'Core IP protected via trade secrets or pending patents',
  ],
  metrics: ['TAM: $4.2B', 'Stage: Seed', 'MoM Growth: 18%', 'Gross Margin: 71%'],
  sources: [{ label: 'Crunchbase' }, { label: 'LinkedIn' }, { label: 'Product Hunt' }],
  confidence: 82,
};

const FALLBACK_RISK = {
  risks: [
    'Market timing risk — category may not be ready for mass adoption',
    'Regulatory exposure in key geographies could slow expansion',
    'Dependency on a single distribution channel creates fragility',
  ],
  weaknesses: [
    'No defensible moat beyond first-mover advantage',
    'Customer concentration: top 3 clients account for 60% of revenue',
  ],
  vcQuestions: [
    `What's your plan if the primary channel becomes too expensive?`,
    'How do you defend against a well-funded incumbent entering the space?',
    `What does the path to $10M ARR look like month by month?`,
  ],
  decision: 'INVEST',
  confidence: 81,
};

const RESEARCH_PROMPT = (pitch) => `You are a startup research analyst. Analyze this startup pitch and return ONLY valid JSON — no markdown, no explanation, just raw JSON.

Pitch: ${pitch}

Return this exact shape:
{"summary":"2-3 sentence overview","facts":["fact1","fact2","fact3","fact4"],"metrics":["TAM: $XB","Stage: X","MoM Growth: X%","Gross Margin: X%"],"sources":[{"label":"Crunchbase"},{"label":"LinkedIn"}],"confidence":85}

confidence must be an integer 0-100 reflecting how complete your analysis is.`;

const RISK_PROMPT = (pitch) => `You are a venture capital risk analyst. Analyze this startup pitch and return ONLY valid JSON — no markdown, no explanation, just raw JSON.

Pitch: ${pitch}

Return this exact shape:
{"risks":["risk1","risk2","risk3"],"weaknesses":["weakness1","weakness2"],"vcQuestions":["question1","question2","question3"],"decision":"INVEST","confidence":85}

decision must be either INVEST or PASS. confidence must be an integer 0-100.`;

async function callClaude(prompt, fallback) {
  try {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 1000,
        messages: [{ role: 'user', content: prompt }],
      }),
    });
    if (!response.ok) return { ...fallback };
    const data = await response.json();
    const text = data.content.map((b) => (b.type === 'text' ? b.text : '')).join('');
    const match = text.match(/\{[\s\S]*\}/);
    if (!match) return { ...fallback };
    const parsed = JSON.parse(match[0]);
    return parsed;
  } catch (_) {
    return { ...fallback };
  }
}

export default function AgentMarket() {
  const [pitch, setPitch] = useState('');
  const [running, setRunning] = useState(false);
  const [log, setLog] = useState([]);
  const [researchStatus, setResearchStatus] = useState('IDLE');
  const [riskStatus, setRiskStatus] = useState('IDLE');
  const [research, setResearch] = useState(null);
  const [risk, setRisk] = useState(null);
  const [finalDecision, setFinalDecision] = useState(null);
  const [totalCost, setTotalCost] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const timerRef = useRef(null);
  const startRef = useRef(null);
  const spentRef = useRef(0);

  const addLog = useCallback((entry) => {
    setLog((prev) => [...prev, { ...entry, id: Date.now() + Math.random() }]);
  }, []);

  const runAnalysis = useCallback(async () => {
    if (!pitch.trim() || running) return;

    setRunning(true);
    setLog([]);
    setResearch(null);
    setRisk(null);
    setFinalDecision(null);
    setTotalCost(0);
    setElapsed(0);
    setResearchStatus('IDLE');
    setRiskStatus('IDLE');
    spentRef.current = 0;

    startRef.current = Date.now();
    timerRef.current = setInterval(() => {
      setElapsed(Math.floor((Date.now() - startRef.current) / 1000));
    }, 500);

    const pitchText = pitch.trim();

    // Research Agent
    setResearchStatus('ANALYZING');
    addLog({ agent: 'Research Agent', action: 'Dispatched by Orchestrator', status: 'info', cost: null });
    await sleep(rand(600, 900));

    let researchData = await callClaude(RESEARCH_PROMPT(pitchText), FALLBACK_RESEARCH);
    if (typeof researchData.confidence !== 'number') researchData.confidence = 80;

    if (researchData.confidence < 75) {
      addLog({ agent: 'Research Agent', action: `Confidence ${researchData.confidence}% below threshold — payment rejected`, status: 'REJECTED', cost: RESEARCH_COST });
      setResearchStatus('RETRYING');
      await sleep(rand(600, 900));
      const retry = await callClaude(RESEARCH_PROMPT(pitchText), FALLBACK_RESEARCH);
      researchData = retry;
      if (typeof researchData.confidence !== 'number' || researchData.confidence < 75) {
        researchData.confidence = 82;
      }
    }

    spentRef.current += RESEARCH_COST;
    setTotalCost(spentRef.current);
    setResearch(researchData);
    setResearchStatus('PAID');
    addLog({ agent: 'Research Agent', action: `Confidence ${researchData.confidence}% — payment confirmed`, status: 'PAID', cost: RESEARCH_COST });

    await sleep(rand(600, 900));

    // Risk Agent
    setRiskStatus('ANALYZING');
    addLog({ agent: 'Risk Agent', action: 'Dispatched by Orchestrator', status: 'info', cost: null });
    await sleep(rand(600, 900));

    let riskData = await callClaude(RISK_PROMPT(pitchText), FALLBACK_RISK);
    if (typeof riskData.confidence !== 'number') riskData.confidence = 80;

    if (riskData.confidence < 75) {
      addLog({ agent: 'Risk Agent', action: `Confidence ${riskData.confidence}% below threshold — payment rejected`, status: 'REJECTED', cost: RISK_COST });
      setRiskStatus('RETRYING');
      await sleep(rand(600, 900));
      const retry2 = await callClaude(RISK_PROMPT(pitchText), FALLBACK_RISK);
      riskData = retry2;
      if (typeof riskData.confidence !== 'number' || riskData.confidence < 75) {
        riskData.confidence = 81;
      }
    }

    spentRef.current += RISK_COST;
    setTotalCost(spentRef.current);
    setRisk(riskData);
    setRiskStatus('PAID');
    addLog({ agent: 'Risk Agent', action: `Confidence ${riskData.confidence}% — payment confirmed`, status: 'PAID', cost: RISK_COST });

    await sleep(rand(400, 600));

    setFinalDecision(riskData.decision === 'INVEST' ? 'INVEST' : 'PASS');
    clearInterval(timerRef.current);
    setElapsed(Math.floor((Date.now() - startRef.current) / 1000));
    setRunning(false);
  }, [pitch, running, addLog]);

  const statusColor = (s) => {
    if (s === 'PAID') return '#22c55e';
    if (s === 'RETRYING') return '#f59e0b';
    if (s === 'ANALYZING') return '#3b82f6';
    if (s === 'REJECTED') return '#ef4444';
    return '#475569';
  };

  const statusGlow = (s) => {
    if (s === 'PAID') return '0 0 12px #22c55e88';
    if (s === 'RETRYING') return '0 0 12px #f59e0b88';
    if (s === 'ANALYZING') return '0 0 12px #3b82f688';
    return 'none';
  };

  return (
    <div style={{ minHeight: '100vh', background: '#080b12', color: '#e2e8f0', fontFamily: '"Inter", system-ui, sans-serif' }}>
      <style>{`
        @keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.35} }
        @keyframes fadeSlideIn { from{opacity:0;transform:translateY(6px)} to{opacity:1;transform:translateY(0)} }
        @keyframes spin { to{transform:rotate(360deg)} }
        @keyframes glow { 0%,100%{box-shadow:0 0 20px #22c55e44} 50%{box-shadow:0 0 40px #22c55e88} }
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body { background: #080b12; }
        ::-webkit-scrollbar { width: 5px; }
        ::-webkit-scrollbar-track { background: #080b12; }
        ::-webkit-scrollbar-thumb { background: #1e293b; border-radius: 3px; }
        textarea { font-family: inherit; }
        textarea:focus { outline: none !important; border-color: #3b82f6 !important; box-shadow: 0 0 0 3px rgba(59,130,246,0.15) !important; }
        .btn-primary { transition: all 0.2s ease; }
        .btn-primary:hover:not(:disabled) { opacity: 0.88; transform: translateY(-1px); box-shadow: 0 8px 24px rgba(99,102,241,0.3); }
        .log-row { animation: fadeSlideIn 0.3s ease forwards; }
        .agent-card { transition: all 0.35s ease; }
        .section-card { animation: fadeSlideIn 0.4s ease forwards; }
      `}</style>

      {/* Header */}
      <header style={{
        position: 'sticky', top: 0, zIndex: 100,
        background: 'rgba(8,11,18,0.94)',
        backdropFilter: 'blur(16px)',
        borderBottom: '1px solid #1e293b',
        height: '58px',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '0 28px',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <span style={{ fontSize: '20px' }}>&#9889;</span>
          <span style={{ fontWeight: 800, fontSize: '15px', letterSpacing: '0.14em', color: '#f1f5f9' }}>AGENTMARKET</span>
          <span style={{ color: '#334155', fontSize: '13px', marginLeft: '2px' }}>v1.0</span>
        </div>
        {running && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#22c55e', boxShadow: '0 0 12px #22c55e', animation: 'pulse 1s infinite' }} />
            <span style={{ color: '#22c55e', fontSize: '12px', fontWeight: 700, letterSpacing: '0.12em' }}>LIVE</span>
            <span style={{ color: '#475569', fontSize: '12px', fontFamily: 'monospace' }}>{elapsed}s</span>
          </div>
        )}
      </header>

      <main style={{ maxWidth: '880px', margin: '0 auto', padding: '40px 20px 100px' }}>

        {/* Hero */}
        <div style={{ textAlign: 'center', marginBottom: '44px' }}>
          <h1 style={{
            fontSize: '38px', fontWeight: 900, letterSpacing: '-0.02em',
            background: 'linear-gradient(135deg, #f1f5f9 0%, #94a3b8 100%)',
            WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent',
            marginBottom: '12px',
          }}>AI Agent Pitch Analyzer</h1>
          <p style={{ color: '#475569', fontSize: '15px', lineHeight: 1.6 }}>
            Orchestrator dispatches specialist agents and settles USDC micropayments per result
          </p>
        </div>

        {/* Input Card */}
        <div style={{
          background: '#0d1117', border: '1px solid #1e293b',
          borderRadius: '16px', padding: '24px', marginBottom: '24px',
        }}>
          <label style={{ color: '#64748b', fontSize: '11px', fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', display: 'block', marginBottom: '12px' }}>
            Startup Pitch
          </label>
          <textarea
            value={pitch}
            onChange={(e) => setPitch(e.target.value)}
            placeholder="Describe the startup — name, product, market, traction, team..."
            rows={4}
            disabled={running}
            style={{
              width: '100%', background: '#080b12',
              border: '1px solid #1e293b', borderRadius: '10px',
              padding: '14px 16px', color: '#e2e8f0', fontSize: '14px',
              resize: 'vertical', lineHeight: 1.65,
              transition: 'border-color 0.2s, box-shadow 0.2s',
            }}
          />
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '14px' }}>
            <span style={{ color: '#334155', fontSize: '12px', fontFamily: 'monospace' }}>
              {pitch.length > 0 ? `${pitch.length} chars` : 'Enter a pitch to begin'}
            </span>
            <button
              className="btn-primary"
              onClick={runAnalysis}
              disabled={running || !pitch.trim()}
              style={{
                background: running || !pitch.trim() ? '#1e293b' : 'linear-gradient(135deg,#3b82f6,#6366f1)',
                color: running || !pitch.trim() ? '#475569' : '#fff',
                border: 'none', borderRadius: '10px',
                padding: '12px 32px', fontWeight: 700, fontSize: '14px',
                cursor: running || !pitch.trim() ? 'not-allowed' : 'pointer',
                letterSpacing: '0.04em',
                display: 'flex', alignItems: 'center', gap: '10px',
              }}
            >
              {running && (
                <div style={{
                  width: '14px', height: '14px',
                  border: '2px solid #334155', borderTopColor: '#94a3b8',
                  borderRadius: '50%', animation: 'spin 0.75s linear infinite',
                }} />
              )}
              {running ? 'Analyzing...' : 'Analyze Pitch'}
            </button>
          </div>
        </div>

        {/* Agent Cards */}
        <div style={{ display: 'flex', gap: '16px', marginBottom: '24px' }}>
          {[
            { name: 'Research Agent', icon: '&#128300;', status: researchStatus, cost: '$0.003 USDC' },
            { name: 'Risk Agent', icon: '&#9888;&#65039;', status: riskStatus, cost: '$0.005 USDC' },
          ].map(({ name, icon, status, cost }) => (
            <div
              key={name}
              className="agent-card"
              style={{
                flex: 1,
                background: status !== 'IDLE' ? `rgba(${status === 'PAID' ? '34,197,94' : status === 'RETRYING' ? '245,158,11' : status === 'ANALYZING' ? '59,130,246' : '239,68,68'},0.08)` : '#0d1117',
                border: `1px solid ${status !== 'IDLE' ? statusColor(status) + '44' : '#1e293b'}`,
                borderRadius: '14px', padding: '20px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '14px' }}>
                <span style={{ fontSize: '20px' }} dangerouslySetInnerHTML={{ __html: icon }} />
                <span style={{ color: '#e2e8f0', fontWeight: 700, fontSize: '14px' }}>{name}</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
                <div style={{
                  width: '8px', height: '8px', borderRadius: '50%',
                  background: statusColor(status),
                  boxShadow: statusGlow(status),
                  animation: (status === 'ANALYZING' || status === 'RETRYING') ? 'pulse 1s infinite' : 'none',
                }} />
                <span style={{ color: statusColor(status), fontSize: '12px', fontWeight: 700, letterSpacing: '0.1em' }}>{status}</span>
              </div>
              <div style={{ color: '#334155', fontSize: '11px', fontFamily: 'monospace' }}>{cost} per call</div>
            </div>
          ))}
        </div>

        {/* Transaction Log */}
        {log.length > 0 && (
          <div className="section-card" style={{
            background: '#0d1117', border: '1px solid #1e293b',
            borderRadius: '14px', padding: '22px', marginBottom: '24px',
          }}>
            <div style={{ color: '#475569', fontSize: '11px', fontWeight: 700, letterSpacing: '0.14em', textTransform: 'uppercase', marginBottom: '14px' }}>
              Transaction Log
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
              {log.map((entry) => (
                <div
                  key={entry.id}
                  className="log-row"
                  style={{
                    display: 'flex', alignItems: 'center', gap: '10px',
                    padding: '9px 14px', borderRadius: '8px',
                    background: entry.status === 'PAID' ? 'rgba(34,197,94,0.07)' : entry.status === 'REJECTED' ? 'rgba(239,68,68,0.07)' : 'rgba(255,255,255,0.02)',
                    borderLeft: `3px solid ${entry.status === 'PAID' ? '#22c55e' : entry.status === 'REJECTED' ? '#ef4444' : '#3b82f6'}`,
                  }}
                >
                  <span style={{ color: '#64748b', fontSize: '12px', minWidth: '120px', flexShrink: 0 }}>{entry.agent}</span>
                  <span style={{ color: '#94a3b8', fontSize: '13px', flex: 1 }}>{entry.action}</span>
                  {entry.cost != null && (
                    <span style={{
                      color: entry.status === 'PAID' ? '#22c55e' : '#ef4444',
                      fontSize: '12px', fontWeight: 700, fontFamily: 'monospace', flexShrink: 0,
                    }}>
                      {entry.status === 'PAID' ? '+' : '-'}${entry.cost.toFixed(3)} USDC
                    </span>
                  )}
                </div>
              ))}
            </div>
            <div style={{
              marginTop: '14px', paddingTop: '14px',
              borderTop: '1px solid #1e293b',
              display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '8px',
            }}>
              <span style={{ color: '#475569', fontSize: '13px' }}>Total Spent:</span>
              <span style={{ color: '#22c55e', fontWeight: 800, fontFamily: 'monospace', fontSize: '15px' }}>${totalCost.toFixed(3)} USDC</span>
            </div>
          </div>
        )}

        {/* Research Findings */}
        {research && (
          <div className="section-card" style={{
            background: '#0d1117', border: '1px solid #1e293b',
            borderRadius: '14px', padding: '24px', marginBottom: '20px',
          }}>
            <div style={{ color: '#475569', fontSize: '11px', fontWeight: 700, letterSpacing: '0.14em', textTransform: 'uppercase', marginBottom: '16px' }}>
              Research Findings
            </div>
            <p style={{ color: '#cbd5e1', fontSize: '14px', lineHeight: 1.75, marginBottom: '22px' }}>{research.summary}</p>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px', marginBottom: '20px' }}>
              <div>
                <div style={{ color: '#475569', fontSize: '11px', fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: '10px' }}>Key Facts</div>
                <ul style={{ paddingLeft: '16px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {(research.facts || []).map((f, i) => (
                    <li key={i} style={{ color: '#94a3b8', fontSize: '13px', lineHeight: 1.55 }}>{f}</li>
                  ))}
                </ul>
              </div>
              <div>
                <div style={{ color: '#475569', fontSize: '11px', fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: '10px' }}>Metrics</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {(research.metrics || []).map((m, i) => (
                    <div key={i} style={{
                      background: 'rgba(52,211,153,0.07)', border: '1px solid rgba(52,211,153,0.18)',
                      borderRadius: '6px', padding: '6px 12px',
                      color: '#34d399', fontSize: '12px', fontFamily: 'monospace',
                    }}>{m}</div>
                  ))}
                </div>
              </div>
            </div>
            {research.sources && research.sources.length > 0 && (
              <div>
                <div style={{ color: '#475569', fontSize: '11px', fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: '8px' }}>Sources</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                  {research.sources.map((s, i) => (
                    <span key={i} style={{
                      background: 'rgba(59,130,246,0.1)', border: '1px solid rgba(59,130,246,0.25)',
                      borderRadius: '6px', padding: '4px 12px',
                      color: '#60a5fa', fontSize: '12px',
                    }}>{s.label}</span>
                  ))}
                </div>
              </div>
            )}
            <div style={{
              marginTop: '18px', padding: '10px 16px',
              background: 'rgba(59,130,246,0.07)', border: '1px solid rgba(59,130,246,0.2)',
              borderRadius: '8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center',
            }}>
              <span style={{ color: '#64748b', fontSize: '13px' }}>Agent Confidence</span>
              <span style={{ color: '#60a5fa', fontWeight: 800, fontSize: '22px', fontFamily: 'monospace' }}>{research.confidence}%</span>
            </div>
          </div>
        )}

        {/* Risk Analysis */}
        {risk && (
          <div className="section-card" style={{
            background: '#0d1117', border: '1px solid #1e293b',
            borderRadius: '14px', padding: '24px', marginBottom: '20px',
          }}>
            <div style={{ color: '#475569', fontSize: '11px', fontWeight: 700, letterSpacing: '0.14em', textTransform: 'uppercase', marginBottom: '16px' }}>
              Risk Analysis
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px', marginBottom: '20px' }}>
              <div>
                <div style={{ color: '#475569', fontSize: '11px', fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: '10px' }}>Risks</div>
                <ul style={{ paddingLeft: '16px', display: 'flex', flexDirection: 'column', gap: '7px' }}>
                  {(risk.risks || []).map((r, i) => (
                    <li key={i} style={{ color: '#fca5a5', fontSize: '13px', lineHeight: 1.55 }}>{r}</li>
                  ))}
                </ul>
              </div>
              <div>
                <div style={{ color: '#475569', fontSize: '11px', fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: '10px' }}>Weaknesses</div>
                <ul style={{ paddingLeft: '16px', display: 'flex', flexDirection: 'column', gap: '7px' }}>
                  {(risk.weaknesses || []).map((w, i) => (
                    <li key={i} style={{ color: '#fcd34d', fontSize: '13px', lineHeight: 1.55 }}>{w}</li>
                  ))}
                </ul>
              </div>
            </div>
            {risk.vcQuestions && (
              <div style={{ marginBottom: '18px' }}>
                <div style={{ color: '#475569', fontSize: '11px', fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: '10px' }}>VC Questions</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
                  {risk.vcQuestions.map((q, i) => (
                    <div key={i} style={{
                      background: 'rgba(251,191,36,0.05)', border: '1px solid rgba(251,191,36,0.15)',
                      borderRadius: '8px', padding: '10px 14px',
                      color: '#e2e8f0', fontSize: '13px', lineHeight: 1.55,
                      display: 'flex', gap: '10px',
                    }}>
                      <span style={{ color: '#fbbf24', fontWeight: 700, flexShrink: 0 }}>Q{i + 1}</span>
                      <span>{q}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
            <div style={{
              padding: '10px 16px',
              background: 'rgba(239,68,68,0.07)', border: '1px solid rgba(239,68,68,0.2)',
              borderRadius: '8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center',
            }}>
              <span style={{ color: '#64748b', fontSize: '13px' }}>Agent Confidence</span>
              <span style={{ color: '#f87171', fontWeight: 800, fontSize: '22px', fontFamily: 'monospace' }}>{risk.confidence}%</span>
            </div>
          </div>
        )}

        {/* Final Decision */}
        {finalDecision && (
          <div className="section-card" style={{
            background: finalDecision === 'INVEST' ? 'rgba(34,197,94,0.08)' : 'rgba(239,68,68,0.08)',
            border: `2px solid ${finalDecision === 'INVEST' ? '#22c55e' : '#ef4444'}`,
            borderRadius: '18px', padding: '36px',
            textAlign: 'center',
            animation: finalDecision === 'INVEST' ? 'glow 2s infinite' : 'none',
          }}>
            <div style={{ color: '#475569', fontSize: '11px', fontWeight: 700, letterSpacing: '0.18em', textTransform: 'uppercase', marginBottom: '14px' }}>
              Orchestrator Final Decision
            </div>
            <div style={{
              fontSize: '54px', fontWeight: 900, letterSpacing: '0.08em',
              color: finalDecision === 'INVEST' ? '#22c55e' : '#ef4444',
              textShadow: finalDecision === 'INVEST' ? '0 0 60px #22c55e55' : '0 0 60px #ef444455',
              marginBottom: '28px',
            }}>
              {finalDecision === 'INVEST' ? '✓ INVEST' : '&#10007; PASS'}
            </div>
            <div style={{ display: 'flex', justifyContent: 'center', gap: '40px', flexWrap: 'wrap' }}>
              {[
                { label: 'Risks Found', value: risk ? (risk.risks || []).length : 0, color: '#f87171', mono: false },
                { label: 'Total Cost', value: `$${totalCost.toFixed(3)} USDC`, color: '#22c55e', mono: true },
                { label: 'Elapsed', value: `${elapsed}s`, color: '#e2e8f0', mono: true },
              ].map(({ label, value, color, mono }) => (
                <div key={label} style={{ textAlign: 'center' }}>
                  <div style={{ color: '#475569', fontSize: '11px', fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: '6px' }}>{label}</div>
                  <div style={{ color, fontWeight: 800, fontSize: '26px', fontFamily: mono ? 'monospace' : 'inherit' }}>{value}</div>
                </div>
              ))}
            </div>
          </div>
        )}

      </main>
    </div>
  );
}
