// src/components/ViewerPanel.jsx
import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.js?url';
import { AnnotationLayer } from 'pdfjs-dist/web/pdf_viewer';
import 'pdfjs-dist/web/pdf_viewer.css';

// pdf.js worker
if (!pdfjsLib.GlobalWorkerOptions.workerSrc) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;
}

const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const getDPR = () => (window.devicePixelRatio || 1);
const toFileUrl = (p) => {
  if (!p) return '';
  const norm = p.replace(/\\/g, '/');
  return norm.startsWith('file://') ? norm : `file://${encodeURI(norm)}`;
};

// 고해상도 렌더 버킷
const pickRenderBucket = (scale, dpr) => {
  const s = scale * (dpr || 1);
  if (s <= 1.1) return 1;
  if (s <= 1.6) return 1.5;
  if (s <= 2.2) return 2;
  if (s <= 3.2) return 3;
  return 4;
};

// [ADD] 페이지/범위 파서: "1,3-5"
function parsePages(input, max) {
  const txt = (input || '').replace(/\s/g, '');
  if (!txt) return [];
  const set = new Set();
  for (const part of txt.split(',')) {
    if (!part) continue;
    if (part.includes('-')) {
      const [a, b] = part.split('-').map((v) => parseInt(v, 10));
      if (Number.isFinite(a) && Number.isFinite(b)) {
        const start = Math.min(a, b);
        const end = Math.max(a, b);
        for (let i = start; i <= end; i++) {
          if (i >= 1 && i <= max) set.add(i);
        }
      }
    } else {
      const v = parseInt(part, 10);
      if (Number.isFinite(v) && v >= 1 && v <= max) set.add(v);
    }
  }
  return Array.from(set).sort((a, b) => a - b);
}

// [ADD] 파일명 유틸 (원하면 유지)
function baseNameNoExt(p) {
  if (!p) return 'export';
  const last = p.split(/[/\\]/).pop() || '';
  return last.replace(/\.[^.]+$/, '') || 'export';
}
function safeFileName(name) {
  return (name || 'export').replace(/[<>:"/\\|?*\x00-\x1F]/g, '_').slice(0, 150);
}

// [ADD] 이 PDF 안의 ‘내장 파일(첨부)’ 개수 계산
async function countEmbeddedFiles(pdfDoc) {
  let total = 0;

  // 1) 문서 수준 첨부(EmbeddedFiles NameTree)
  try {
    const atts = await pdfDoc.getAttachments?.();
    if (atts && typeof atts === 'object') {
      total += Object.keys(atts).length;
    }
  } catch (_) {}

  // 2) 페이지 주석 중 FileAttachment (클립 모양 아이콘)
  try {
    const n = pdfDoc.numPages || 0;
    for (let i = 1; i <= n; i++) {
      const page = await pdfDoc.getPage(i);
      const ann = await page.getAnnotations({ intent: 'display' });
      total += ann.filter(a => a?.subtype === 'FileAttachment' || a?.file).length;
    }
  } catch (_) {}

  return total;
}

export default function ViewerPanel({ sourceFile, isLoading }) {
  // 공통 상태
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const dragRef = useRef({ dragging: false, startX: 0, startY: 0, startOffset: { x: 0, y: 0 }, lockX: false });

  // 이미지
  const [imgRotation, setImgRotation] = useState(0);

  // PDF
  const canvasRef = useRef(null);
  const annoRef = useRef(null);
  const [pdfDoc, setPdfDoc] = useState(null);
  const [pdfPageCount, setPdfPageCount] = useState(0);
  const [page, setPage] = useState(1);

  // [ADD] 내보내기 입력(비제어 ref → 포커스 문제 없음)
  const exportPagesRef = useRef(null);
  const exportNameRef = useRef(null);

  // [ADD] 원본 자동 리로드 트리거
  const [reloadTick, setReloadTick] = useState(0);
  const [forcePathLoad, setForcePathLoad] = useState(false);

  // [ADD] 이 PDF 내부 첨부 파일 개수
  const [embeddedCount, setEmbeddedCount] = useState(0);
  const embeddedWarnedRef = useRef(false);

  const isPdf = useMemo(() => {
    const ext = (sourceFile?.ext || '').toLowerCase();
    const path = (sourceFile?.path || '').toLowerCase();
    return ext === '.pdf' || path.endsWith('.pdf');
  }, [sourceFile?.ext, sourceFile?.path]);
  const isImage = !!sourceFile && !isPdf;

  // 파일 바뀔 때만 초기화
  const prevPathRef = useRef(null);
  useEffect(() => {
    const curr = sourceFile?.path || '';
    if (prevPathRef.current === curr) return;
    prevPathRef.current = curr;

    setScale(1);
    setOffset({ x: 0, y: 0 });
    setImgRotation(0);
    setPage(1);
    setPdfDoc(null);
    setPdfPageCount(0);
    setEmbeddedCount(0);            // [ADD]
    embeddedWarnedRef.current = false; // [ADD]
    setTimeout(() => {
      if (exportPagesRef.current) exportPagesRef.current.value = '';
      if (exportNameRef.current) exportNameRef.current.value = '';
    }, 0);
  }, [sourceFile?.path]);

  // CMaps/Fonts 경로 (public/pdfjs/... 위치)
  const CMAP_URL = useMemo(() => new URL('pdfjs/cmaps/', window.location.href).toString(), []);
  const STANDARD_FONTS_URL = useMemo(() => new URL('pdfjs/standard_fonts/', window.location.href).toString(), []);

  // 공통 getDocument 옵션
  const docOptsBase = useMemo(() => ({
    enableXfa: true,
    cMapUrl: CMAP_URL,
    cMapPacked: true,
    standardFontDataUrl: STANDARD_FONTS_URL,
    useSystemFonts: true,
  }), [CMAP_URL, STANDARD_FONTS_URL]);

  // PDF 로드: buffer → dataUrl → path(file://) (export 후엔 path 강제)
  useEffect(() => {
    let canceled = false;
    (async () => {
      if (!isPdf) return;
      try {
        let task = null;
        if (sourceFile?.buffer && !forcePathLoad) {
          const data = new Uint8Array(sourceFile.buffer);
          task = pdfjsLib.getDocument({ ...docOptsBase, data });
        } else if (sourceFile?.dataUrl && !forcePathLoad) {
          const ab = await (await fetch(sourceFile.dataUrl)).arrayBuffer();
          task = pdfjsLib.getDocument({ ...docOptsBase, data: ab });
        } else if (sourceFile?.path) {
          task = pdfjsLib.getDocument({ ...docOptsBase, url: toFileUrl(sourceFile.path) });
        } else {
          return;
        }

        task.onPassword = (update) => {
          const pw = window.prompt('암호로 보호된 PDF입니다. 비밀번호를 입력하세요.');
          update(pw || '');
        };

        const doc = await task.promise;
        if (canceled) return;
        setPdfDoc(doc);
        setPdfPageCount(doc.numPages || 0);
        setPage(1);

        // 기본 입력값
        setTimeout(() => {
          if (exportPagesRef.current) exportPagesRef.current.value = '1';
          if (exportNameRef.current) {
            const base = baseNameNoExt(sourceFile?.path || '');
            exportNameRef.current.value = `${base}_p1`;
          }
        }, 0);

        setForcePathLoad(false);
      } catch (e) {
        console.error('PDF 로드 실패:', e);
        setPdfDoc(null);
        setPdfPageCount(0);
      }
    })();
    return () => { canceled = true; };
  }, [isPdf, sourceFile?.buffer, sourceFile?.dataUrl, sourceFile?.path, docOptsBase, forcePathLoad, reloadTick]);

  // [ADD] 이 PDF 안의 ‘첨부 파일’ 개수 검사 → 2개 이상이면 팝업 1회
  useEffect(() => {
    let canceled = false;
    (async () => {
      if (!isPdf || !pdfDoc) return;
      try {
        const n = await countEmbeddedFiles(pdfDoc);
        if (canceled) return;
        setEmbeddedCount(n);
        if (n >= 2 && !embeddedWarnedRef.current) {
          embeddedWarnedRef.current = true;
          alert(`이 PDF 안에 첨부된 파일이 ${n}개 있습니다.`);
        }
      } catch (e) {
        // 무시 (일부 PDF에서 attachments 접근 실패 가능)
      }
    })();
    return () => { canceled = true; };
  }, [isPdf, pdfDoc]);

  // 렌더 버킷
  const renderBucket = useMemo(() => pickRenderBucket(scale, getDPR()), [scale]);

  // PDF 렌더
  const renderPdf = useCallback(async () => {
    if (!isPdf || !pdfDoc || !canvasRef.current) return;
    try {
      const p = await pdfDoc.getPage(page);
      const viewport = p.getViewport({ scale: renderBucket });

      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d', { alpha: false });
      const dpr = getDPR();

      canvas.width = Math.floor(viewport.width * dpr);
      canvas.height = Math.floor(viewport.height * dpr);
      canvas.style.width = `${viewport.width}px`;
      canvas.style.height = `${viewport.height}px`;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      await p.render({ canvasContext: ctx, viewport }).promise;

      if (annoRef.current) {
        const annotations = await p.getAnnotations({ intent: 'display' });
        const div = annoRef.current;
        div.style.position = 'absolute';
        div.style.left = '0';
        div.style.top = '0';
        div.style.width = `${viewport.width}px`;
        div.style.height = `${viewport.height}px`;
        div.innerHTML = '';
        AnnotationLayer.render({
          annotations,
          div,
          viewport,
          page: p,
          renderForms: true,
          linkService: null,
          enableScripting: false,
        });
      }
    } catch (e) {
      console.error('PDF 렌더 실패:', e);
    }
  }, [isPdf, pdfDoc, page, renderBucket]);

  useEffect(() => { renderPdf(); }, [renderPdf]);

  // 인터랙션: 휠/팬
  const onWheel = (e) => {
    if (!sourceFile) return;
    e.preventDefault();
    const { deltaX, deltaY, ctrlKey, shiftKey } = e;
    if (ctrlKey) {
      const factor = deltaY > 0 ? 0.95 : 1.05;
      setScale((prev) => clamp(prev * factor, 0.1, 8));
    } else if (shiftKey) {
      setOffset((prev) => ({ ...prev, x: prev.x - deltaY }));
    } else {
      if (Math.abs(deltaX) > Math.abs(deltaY)) {
        setOffset((prev) => ({ ...prev, x: prev.x - deltaX }));
      } else {
        setOffset((prev) => ({ ...prev, y: prev.y - deltaY }));
      }
    }
  };

  const onMouseDown = (e) => {
    if (!sourceFile) return;
    dragRef.current.dragging = true;
    dragRef.current.startX = e.clientX;
    dragRef.current.startY = e.clientY;
    dragRef.current.startOffset = { ...offset };
    dragRef.current.lockX = e.shiftKey;
  };
  const onMouseMove = (e) => {
    if (!dragRef.current.dragging) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    setOffset((prev) => ({
      x: dragRef.current.startOffset.x + dx,
      y: dragRef.current.lockX ? prev.y : (dragRef.current.startOffset.y + dy),
    }));
  };
  const onMouseUp = () => { dragRef.current.dragging = false; };
  const onMouseLeave = () => { dragRef.current.dragging = false; };

  // 이미지 소스/스타일
  const imageSrc = useMemo(() => {
    if (!isImage) return '';
    return sourceFile?.dataUrl || (sourceFile?.path ? toFileUrl(sourceFile.path) : '');
  }, [isImage, sourceFile?.dataUrl, sourceFile?.path]);

  const imageStyle = useMemo(() => ({
    transform: `translate(${offset.x}px, ${offset.y}px) rotate(${imgRotation}deg) scale(${scale})`,
    transformOrigin: 'center center',
    willChange: 'transform',
    display: 'block',
    maxWidth: 'none',
    maxHeight: 'none',
    imageRendering: scale >= 1.2 ? 'crisp-edges' : 'auto',
  }), [offset.x, offset.y, imgRotation, scale]);

  // 툴바
  const Toolbar = () => {
    const canPdf = isPdf;
    return (
      <div className="topbar app-surface" style={{ position: 'sticky', top: 0, zIndex: 10 }}>
        <div className="left" style={{ display: 'flex', gap: 8 }}>
          <button className="button button--ghost" onClick={() => setScale(s => clamp(s / 1.1, 0.1, 8))} title="축소">-</button>
          <button className="button button--ghost" onClick={() => setScale(s => clamp(s * 1.1, 0.1, 8))} title="확대">+</button>
          <button className="button button--ghost" onClick={() => { setScale(1); setOffset({ x: 0, y: 0 }); }}>원본 100%</button>
        </div>

        {canPdf ? (
          <div className="center" style={{ flex: 1, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 10 }}>
            <button className="button button--icon"
              onClick={() => setPage(p => clamp(p - 1, 1, pdfPageCount))}
              disabled={page <= 1}
              title="이전 페이지">←</button>

            <span className="section-title">페이지 {page} / {pdfPageCount || '-'}</span>

            <button className="button button--icon"
              onClick={() => setPage(p => clamp(p + 1, 1, pdfPageCount))}
              disabled={page >= pdfPageCount}
              title="다음 페이지">→</button>

            {/* 다중 페이지 내보내기 입력 (비제어) */}
            <input
              ref={exportPagesRef}
              className="input"
              placeholder="예: 1 또는 1,3-5"
              title="내보낼 페이지(예: 1 또는 1,3-5)"
              style={{ width: 130 }}
            />

            {/* 파일명 입력 (확장자 제외) */}
            <input
              ref={exportNameRef}
              className="input"
              placeholder="내보낼 파일명"
              title="내보낼 파일명(확장자 제외)"
              style={{ width: 180 }}
            />

            {/* 내보내기 + 자동 리로드 */}
            <button
              className="button button--primary"
              onClick={async () => {
                try {
                  if (!sourceFile?.path) return;

                  const inputText = exportPagesRef.current?.value || String(page);
                  const pages = parsePages(inputText, pdfPageCount);
                  if (!pages.length) {
                    alert('내보낼 페이지를 올바르게 입력하세요. 예: 1 또는 1,3-5');
                    return;
                  }

                  const base = baseNameNoExt(sourceFile.path);
                  const defaultName = `${base}_p${pages.length === 1 ? pages[0] : `${pages[0]}-${pages[pages.length - 1]}`}`;
                  const outFileName = safeFileName(exportNameRef.current?.value || defaultName);

                  // 주의: preload에서 window.api.pdf.exportAndDelete를 pdf:exportAndDelete로 매핑해둔 것으로 가정
                  const res = await window.api.pdf.exportAndDelete({
                    srcPath: sourceFile.path,
                    pages,
                    outFileName, // 메인에서 미사용이어도 무해
                  });

                  if (res?.ok) {
                    alert(`내보내기 완료\n저장: ${res.exported?.join('\n')}\n백업: ${res.backup}\n(원본에서 선택 페이지 삭제)`);
                    setForcePathLoad(true);
                    setReloadTick((t) => t + 1);

                    setTimeout(() => {
                      if (exportPagesRef.current) exportPagesRef.current.value = '1';
                      if (exportNameRef.current) exportNameRef.current.value = `${base}_p1`;
                    }, 0);
                  } else if (res?.reason !== 'canceled') {
                    alert('내보내기에 실패했습니다.');
                  }
                } catch (e) {
                  alert(e?.message || String(e));
                }
              }}
              title="입력한 페이지를 새 PDF로 내보내고 원본에서 삭제, 파일명 지정"
            >
              내보내기
            </button>
          </div>
        ) : (
          <div className="center" style={{ flex: 1, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 12 }}>
            <button className="button button--ghost" onClick={() => setImgRotation(r => (r + 270) % 360)} title="반시계 회전">⟲</button>
            <span className="section-title">{imgRotation}°</span>
            <button className="button button--ghost" onClick={() => setImgRotation(r => (r + 90) % 360)} title="시계 회전">⟳</button>
          </div>
        )}

        <div className="right" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span className="badge">Zoom {(scale * 100).toFixed(0)}%</span>
        </div>
      </div>
    );
  };

  // [ADD] 안내 인포바: 이 PDF 안의 첨부 파일 개수
  const InfoBar = () => {
    if (!isPdf || embeddedCount <= 1) return null;
    return (
      <div
        className="app-surface"
        style={{
          margin: '8px auto 0',
          padding: '10px 12px',
          borderRadius: 10,
          border: '1px solid var(--border)',
          background: 'var(--surface)',
          width: 'fit-content',
          color: 'var(--text-muted)',
          fontSize: '14px'
        }}
      >
        이 PDF 안에 첨부된 파일이 {embeddedCount}개 있습니다.
      </div>
    );
  };

  // 렌더
  return (
    <div className="panel viewer-panel" style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <Toolbar />
      <InfoBar />

      <div
        className="viewer-stage"
        onWheel={onWheel}
        onMouseDown={onMouseDown}
        onMouseMove={onMouseMove}
        onMouseUp={onMouseUp}
        onMouseLeave={onMouseLeave}
        style={{
          position: 'relative',
          width: '100%',
          height: 'calc(100% - 56px)',
          overflow: 'auto',
        }}
      >
        {isPdf && pdfDoc && (
          <div
            style={{
              position: 'relative',
              transform: `translate(${offset.x}px, ${offset.y}px) scale(${(scale / pickRenderBucket(scale, getDPR())).toFixed(4)})`,
              transformOrigin: '0 0',
              willChange: 'transform',
            }}
          >
            <canvas ref={canvasRef} />
            <div ref={annoRef} className="annotationLayer" />
          </div>
        )}

        {isImage && imageSrc && (
          <img
            src={imageSrc}
            alt="문서 이미지"
            style={imageStyle}
          />
        )}

        {!sourceFile && (
          <div className="section-title">PDF/이미지를 선택하세요.</div>
        )}
      </div>
    </div>
  );
}
