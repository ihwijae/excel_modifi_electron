import React from 'react';

function TabButtons({ activeTab, setActiveTab }) {
  return (
    <nav className="tab-nav">
      <button
        onClick={() => setActiveTab('business')}
        className={activeTab === 'business' ? 'active' : ''}
      >
        📄 경영상태 분석
      </button>
      <button
        onClick={() => setActiveTab('credit')}
        className={activeTab === 'credit' ? 'active' : ''}
      >
        ✨ 신용평가 일괄 업데이트
      </button>
    </nav>
  );
}

export default TabButtons;