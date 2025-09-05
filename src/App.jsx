// src/App.jsx
import React, { useMemo, useState } from 'react';
import './App.css';
import './styles/tokens.css';
import './styles/typography.css';
import './styles/pdf-annotation.css';


import TabButtons from './components/TabButtons';
import ViewerPanel from './components/ViewerPanel';
import PreviewPanel from './components/PreviewPanel';
import ControlsPanel from './components/ControlsPanel';

function App() {
  const [activeTab, setActiveTab] = useState('business');

  // 입력
  const [excelPath, setExcelPath] = useState('');
  const [bizNo, setBizNo] = useState('');

  // 상태
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // 파일 미리보기 상태 (PDF/이미지)
  const [sourceFile, setSourceFile] = useState(null);
  const [fileLoading, setFileLoading] = useState(false);

  // 엑셀 조회/업데이트
  const [findRes, setFindRes] = useState(null); // {found,sheetName,anchor,fields:{...}}
  const [updates, setUpdates] = useState({});   // {라벨: 값}
  const [dryRun, setDryRun]   = useState(null); // {sheetName, anchor, diff:[...]}

  const labels = useMemo(
    () => (findRes?.fields ? Object.keys(findRes.fields) : []),
    [findRes]
  );

  // ------------ 파일 열기 ------------
  const onFileOpen = async () => {
    try {
      setFileLoading(true);
      const res = await window.api.file.open();
      if (!res) return; // 사용자 취소

      const { path: filePath, ext, mime, base64 } = res;

      // base64 → dataUrl/ArrayBuffer
      const dataUrl = `data:${mime};base64,${base64}`;

      let buffer = null;
      if (ext === '.pdf') {
        // base64 -> ArrayBuffer
        const binStr = atob(base64);
        const len = binStr.length;
        const bytes = new Uint8Array(len);
        for (let i = 0; i < len; i++) bytes[i] = binStr.charCodeAt(i);
        buffer = bytes.buffer;
      }

      setSourceFile({
        path: filePath,
        ext,
        mime,
        dataUrl: ext === '.pdf' ? null : dataUrl, // 이미지는 dataUrl로, PDF는 canvas에서 buffer 사용
        buffer, // PDF만 사용
      });
    } catch (e) {
      console.error('파일 열기 실패:', e);
      alert(e?.message || String(e));
    } finally {
      setFileLoading(false);
    }
  };

  // ------------ 엑셀 핸들러 ------------
  const handleFind = async () => {
    setError('');
    setDryRun(null);
    setFindRes(null);

    if (!excelPath || !bizNo) {
      setError('엑셀 경로와 사업자번호를 입력하세요.');
      return;
    }

    try {
      setLoading(true);
      const res = await window.api.excel.find({ excelPath, bizNo });
      if (!res?.found) {
        setError(res?.reason || '해당 사업자번호를 찾지 못했습니다.');
      }
      setFindRes(res || null);

      const init = {};
      res?.fields && Object.keys(res.fields).forEach(k => { init[k] = ''; });
      setUpdates(init);
    } catch (e) {
      setError(e?.message || String(e));
    } finally {
      setLoading(false);
    }
  };

  const handleDryRun = async () => {
    setError('');
    setDryRun(null);

    if (!findRes?.found) {
      setError('먼저 조회하세요.');
      return;
    }

    try {
      const update = Object.fromEntries(
        Object.entries(updates).filter(([, v]) => (v ?? '') !== '')
      );
      const res = await window.api.excel.dryRunUpdate({
        excelPath,
        bizNo,
        update
      });
      setDryRun(res);
    } catch (e) {
      setError(e?.message || String(e));
    }
  };

  const handleCommit = async () => {
    setError('');

    if (!dryRun?.diff?.length) {
      setError('변경 미리보기가 비어 있습니다.');
      return;
    }

    try {
      setSaving(true);
      const res = await window.api.excel.commitUpdate({
        excelPath,
        diff: dryRun.diff
      });
      if (res?.ok) {
        await handleFind();
        setDryRun(null);
        alert('저장 완료!');
      } else {
        setError('저장 실패');
      }
    } catch (e) {
      setError(e?.message || String(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="main-container">
      <header className="app-header">
        <TabButtons activeTab={activeTab} setActiveTab={setActiveTab} />
      </header>

      <main className="content-area">
        {/* 좌측: 뷰어 (PDF/이미지 미리보기) */}
        <ViewerPanel sourceFile={sourceFile} isLoading={fileLoading} />

        {/* 가운데: 조회 결과 + 변경 미리보기 */}
        <PreviewPanel
          activeTab={activeTab}
          findRes={findRes}
          labels={labels}
          updates={updates}
          setUpdates={setUpdates}
          dryRun={dryRun}
          loading={loading}
          error={error}
        />

        {/* 우측: 컨트롤 (입력/버튼 + 파일열기) */}
        <ControlsPanel
          activeTab={activeTab}
          // 파일열기 관련
          sourceFile={sourceFile}
          onFileOpen={onFileOpen}
          isLoading={fileLoading}
          // 엑셀 관련
          excelPath={excelPath}
          setExcelPath={setExcelPath}
          bizNo={bizNo}
          setBizNo={setBizNo}
          onFind={handleFind}
          onDryRun={handleDryRun}
          onCommit={handleCommit}
          loading={loading}
          saving={saving}
        />
      </main>
    </div>
  );
}

export default App;
