// src/components/ControlsPanel.jsx
import React from 'react';

// App.jsx로부터 props를 전달받도록 수정
function ControlsPanel({
  activeTab,
  sourceFile = null,         // ← 기본값: null
  onFileOpen = () => {},     // ← 기본 핸들러
  isLoading = false,         // ← 기본 로딩값
}) {

  const renderBusinessTabControls = () => (
    <>
      <div className="control-group">
        <h3 className="group-title">1. 원본 파일 선택</h3>
        <div className="input-group">
          {/* 안전 접근: sourceFile?.path */}
          <input
            type="text"
            readOnly
            placeholder="PDF/이미지 파일을 열어주세요."
            value={sourceFile?.path ?? ''}
          />
          <button onClick={onFileOpen} disabled={isLoading}>
            {isLoading ? '로딩중...' : '📁 PDF/이미지 열기'}
          </button>
        </div>
      </div>

      {/* ... 이하 다른 컨트롤 그룹들은 그대로 유지 ... */}
      <div className="control-group">
        <h3 className="group-title">2. 업데이트 대상 설정</h3>
        <div className="grid-layout">
          <label>자료 종류:</label>
          <select>
            <option>-- 자료 종류 선택 --</option>
            <option>전기경영상태</option>
            <option>통신경영상태</option>
            <option>소방경영상태</option>
          </select>
          <label>DB 경로:</label>
          <div className="input-group">
            <input type="text" readOnly placeholder="자료 종류 선택 시 자동 지정" />
            <button title="DB 경로 수동 설정">🔧</button>
          </div>
        </div>
        <div className="button-stack">
          <button className="secondary-button">🎨 연말 색상 업데이트</button>
          <button className="secondary-button">✨ 신용평가 유효기간 갱신</button>
        </div>
      </div>

      <div className="control-group scrollable-group">
        <h3 className="group-title">3. 데이터 입력</h3>
        <p className="description">
          OCR 기능이 제거되었습니다. <br />
          업체 조회 후 중앙 패널에서 값을 직접 수정하세요.
        </p>
      </div>

      <div className="control-group">
        <h3 className="group-title">4. 처리 완료 파일 보관 경로</h3>
        <div className="input-group">
          <input type="text" placeholder="자료를 보관할 최상위 폴더" />
          <button>📂 선택</button>
        </div>
      </div>

      <div className="control-group">
        <h3 className="group-title">5. 실행</h3>
        <div className="action-buttons">
          <button>1. 업체 조회 (중앙 패널)</button>
          <button>2. 변경 미리보기 생성</button>
          <div className="checkbox-group">
            <input type="checkbox" id="dataOnly" />
            <label htmlFor="dataOnly">자료 파일 없이 데이터만 저장</label>
          </div>
          <button className="save-button">3. 확정 및 엑셀 저장</button>
        </div>
      </div>
    </>
  );

  const renderCreditTabControls = () => (
    <div className="placeholder-text">
      <p>✨ 신용평가 일괄 업데이트 기능이 여기에 표시됩니다.</p>
    </div>
  );

  return (
    <div className="panel controls-panel">
      {activeTab === 'business' ? renderBusinessTabControls() : renderCreditTabControls()}
    </div>
  );
}

export default ControlsPanel;
