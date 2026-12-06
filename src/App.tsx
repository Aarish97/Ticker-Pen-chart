import React from 'react';
import TradingChart from './TradingChart';

const FRAME_PARAM = '__chart_workspace';

export function App() {
  const inChartFrame = new URLSearchParams(window.location.search).get(FRAME_PARAM) === '1';

  if (inChartFrame) {
    return (
      <div style={{ width: '100%', height: '100vh', margin: 0, padding: 0, overflow: 'hidden' }}>
        <TradingChart />
      </div>
    );
  }

  const frameUrl = new URL(window.location.href);
  frameUrl.searchParams.set(FRAME_PARAM, '1');

  return (
    <iframe
      title="Trading chart workspace"
      src={frameUrl.toString()}
      allow="fullscreen"
      style={{ display: 'block', width: '100%', height: '100vh', border: 0, overflow: 'hidden' }}
    />
  );
}

export default App;
