// [src/components/ControlsPanel.jsx 파일을 이 코드로 교체]

import React from 'react';

// 나중에 App.jsx에서 상태(state)와 함수(props)를 전달받을 예정입니다.
function ControlsPanel({ activeTab }) {
  // config.py의 COLUMN_MAP을 기반으로 데이터 필드 목록을 만듭니다.
  const dataFields = [
    '상호', '대표자', '사업자등록번호', '지역', '시평액', '3년실적', 
    '5년실적', '부채비율', '유동비율', '영업기간', '신용평가', '여성기업', 
    '건설고용자수', '일자리창출실적', '시공품질평가', '비고'
  ];

  // 각 기능 그룹을 렌더링하는 함수 (가독성을 위해 분리)
  const renderFileControl = () => (
    <div className="control-group">
      <h3 className="group-title">1. 원본 파일 선택</h3>
      <div className="input-group">
        <input type="text" readOnly placeholder="PDF/이미지 파일을 열어주세요." />
        <button>📁 파일 열기</button>
      </div>
    </div>
  );

  const renderDbControl = () => (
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
          <button>🔧 DB 경로 설정</button>
        </div>
      </div>
      <div className="button-stack">
        <button className="secondary-button">🎨 연말 색상 업데이트</button>
        <button className="secondary-button">✨ 신용평가 유효기간 갱신</button>
      </div>
    </div>
  );

  const renderRoiControl = () => (
    <div className="control-group">
      <h3 className="group-title">3. 데이터 영역 지정</h3>
      <div className="roi-grid">
        {dataFields.map(field => (
          <React.Fragment key={field}>
            <label>{field}:</label>
            <div className="input-group">
              <input type="text" />
              <button className="roi-button">지정</button>
            </div>
          </React.Fragment>
        ))}
      </div>
    </div>
  );

  const renderArchiveControl = () => (
    <div className="control-group">
      <h3 className="group-title">4. 처리 완료 파일 보관 경로</h3>
      <div className="input-group">
        <input type="text" placeholder="자료를 보관할 최상위 폴더를 선택하세요." />
        <button>📂 기본 경로 선택</button>
      </div>
    </div>
  );
  
  const renderActionButtons = () => (
    <div className="control-group">
      <h3 className="group-title">5. 실행</h3>
      <div className="action-buttons">
        <button>1. 지정 영역 분석</button>
        <button>2. 원본 데이터 비교</button>
        <div className="checkbox-group">
          <input type="checkbox" id="dataOnly" />
          <label htmlFor="dataOnly">자료 파일 없이 데이터만 저장</label>
        </div>
        <button className="save-button">3. 확정 및 엑셀 저장</button>
      </div>
    </div>
  );

  // activeTab 값에 따라 다른 UI를 보여줄 수 있습니다.
  if (activeTab === 'business') {
    return (
    <div className="panel controls-panel">
      {/* [핵심 수정] 각 UI 그룹을 렌더링하는 함수를 명시적으로 호출 */}
      {renderFileControl()}
      {renderDbControl()}
      {renderRoiControl()}
      {renderArchiveControl()}
      {renderActionButtons()}
    </div>
  );
  } else if (activeTab === 'credit') {
    return (
      <div className="panel controls-panel">
        <p>신용평가 업데이트 컨트롤</p>
      </div>
    );
  }
  return null;
}

export default ControlsPanel;