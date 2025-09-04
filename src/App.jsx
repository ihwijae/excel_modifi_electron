// [src/App.jsx 파일 전체를 이 코드로 교체]

import React, { useState } from 'react';
import './App.css';

// 1. 방금 만든 컴포넌트들을 import
import TabButtons from './components/TabButtons';
import ViewerPanel from './components/ViewerPanel';
import PreviewPanel from './components/PreviewPanel';
import ControlsPanel from './components/ControlsPanel';

function App() {
  const [activeTab, setActiveTab] = useState('business');

  return (
    <div className="main-container">
      <header className="app-header">
        {/* 2. 탭 버튼 컴포넌트 사용 */}
        <TabButtons activeTab={activeTab} setActiveTab={setActiveTab} />
      </header>
      <main className="content-area">
        {/* 3. 각 패널 컴포넌트들을 조립 */}
        <ViewerPanel />
        {/* 경영상태 분석 탭일 때만 미리보기 패널을 보여줌 (예시) */}
        {activeTab === 'business' && <PreviewPanel />}
        <ControlsPanel activeTab={activeTab} />
      </main>
    </div>
  );
}

export default App;