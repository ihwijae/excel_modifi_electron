# 인계 문서 (Electron + React + Python 마이그레이션)

본 문서는 현재까지 작업 상황, 적용 변경사항, 실행/검증 방법, 다음 단계 TODO, 그리고 다음 세션용 인계 프롬프트를 포함합니다.

## 개요
- 목적: 기존 Python 기반 UI를 Electron + React로 이전하면서, 문서 뷰잉(PDF/이미지), Excel 조회/미리보기/커밋 기능을 데스크탑 앱으로 제공
- 현재 상태: PDF/이미지 뷰어, PDF 페이지 내보내기, Excel 조회/드라이런/커밋 워커 로직 구현, IPC 브릿지 기본 완성
- 미완/보류: ControlsPanel의 Excel 조작 버튼과 App 핸들러 연결, 일부 텍스트/인코딩 정리, Python OCR 연동

## 실행 방법
- 개발 실행: `npm run dev`
  - 개발자도구 자동 열림 제거됨. 필요 시 `F12`로 수동 오픈
- 단독 실행: `npm start` (번들 빌드 없이 현재 코드로 실행)
- 빌드: `npm run build` (Vite 빌드 + electron-builder)

## 이번 세션 주요 변경사항
- 개발자도구 자동 오픈 제거
  - 파일: `electron/main.js`
  - 내용: 개발 모드에서 `win.webContents.openDevTools` 호출 제거. 단축키 `F12`는 유지
- 파일 재읽기 IPC 추가 (PDF 내보내기 후 안정적 리로드용)
  - 파일: `electron/main.js`, `electron/preload.js`
  - 채널: `file:read` (경로 → `{ path, ext, mime, base64 }` 반환)
- 뷰어 리로드 안정화 및 캐시 회피
  - 파일: `src/components/ViewerPanel.jsx`
  - 내용: `overridePdfBuffer` 상태 추가(IPC로 읽은 바이트 우선 로드), file URL에 `?v=${Date.now()}` 추가로 캐시 우회, 경로 변경 시 override 초기화
- PDF 내 첨부(임베드) 파일/논리 문서 수 감지 팝업
  - 파일: `src/components/ViewerPanel.jsx`
  - 내용: PDF 로드 후 1회 팝업으로 알림 (2개 이상 시)

## 사용/검증 가이드
1) PDF/이미지 열기
   - 우측 패널에서 파일 선택 → 좌측 뷰어에 표시됨
2) PDF 내보내기
   - 뷰어 상단 툴바에서 페이지 입력(예: `1,3-5`) → 내보내기 클릭
   - 내보내기 완료 팝업 후, 원본 PDF가 즉시 수정된 상태로 다시 렌더되어야 함
3) 첨부/다문서 감지
   - 첨부/임베드 파일 또는 논리적으로 여러 문서로 구성된 PDF 로드 시, 2개 이상이면 1회 팝업 표시
4) Excel 동작
   - 중앙 패널(PreviewPanel)은 표시 준비 완료
   - App에 `handleFind / handleDryRun / handleCommit` 구현되어 있으나 ControlsPanel 버튼 연결 미완

## 남은 TODO
- ControlsPanel과 App 핸들러 연결
  - 엑셀 경로, 사업자번호 입력, 조회/미리보기/커밋 버튼을 실제 핸들러에 바인딩
  - 실행/로딩/에러 상태를 적절히 표시
- 텍스트/인코딩 정리
  - 일부 한글 주석/문구가 깨져 보이는 부분 교정
- 뷰어 안내 문구 정리/표준화 (팝업 메시지 포함)
- Python 연동 판단 및 적용
  - `python-shell`로 OCR/엑셀 보조 기능(필요 시) IPC 추가 설계
- 에러/예외 UX
  - IPC 실패/파일 접근 실패 시 사용자 친화적 안내

## 파일 트리(핵심)
- `electron/main.js` (창/IPC, PDF 내보내기/원본수정)
- `electron/preload.js` (window.api 브릿지)
- `electron/workers/excel-worker.js` (Excel 조회/드라이런/커밋)
- `electron/utils/sanitizeXlsx.js` (xlsx 전처리: comments/threaded/VML 제거)
- `src/components/ViewerPanel.jsx` (PDF/이미지 뷰어 + 내보내기 + 재로딩)
- `src/components/PreviewPanel.jsx` (조회/드라이런 미리보기)
- `src/components/ControlsPanel.jsx` (우측 컨트롤, 일부 미완)

## 알려진 이슈/주의
- 일부 문자열/주석이 인코딩 문제로 깨져 보일 수 있음 (Windows 콘솔/파일 인코딩 영향)
- 대용량 PDF를 베이스64로 넘길 때 비용이 있음 → 현재는 경로 기반 로딩 우선 + 필요 시 IPC로 버퍼 대체
- Excel 파일은 특수 주석/VML 제거 후 로딩하도록 설계됨. 예외 파일이 있으면 스펙 보강 필요

---

## 다음 세션 인계 프롬프트 (붙여넣기용)
다음 메시지를 코딩 어시스턴트에 그대로 붙여넣어 주세요.

```
프로젝트 컨텍스트:
- Electron + React 기반 데스크탑 앱 (Vite 개발 서버 사용)
- PDF/이미지 뷰어와 PDF 내보내기(선택 페이지 추출 + 원본 수정) 구현됨
- Excel 조회/드라이런/커밋은 워커(exceljs)로 구현, 프런트는 중앙 미리보기까지 구성됨

현재 상태 요약:
- 개발자도구 자동 오픈 OFF (F12로 수동)
- IPC 추가: file:read (경로 → base64)
- ViewerPanel: overridePdfBuffer로 내보내기 후 안정적 재로딩, file:// 캐시 무력화
- 첨부/다문서 감지 팝업: 2개 이상 시 1회 알림
- ControlsPanel의 Excel 관련 버튼/입력은 미연결 상태

우선 작업 목표:
1) ControlsPanel과 App 핸들러 연결
   - `src/App.jsx`의 `excelPath`, `bizNo`, `onFind`, `onDryRun`, `onCommit`를 `src/components/ControlsPanel.jsx`에 바인딩
   - 실행/로딩/에러 상태를 적절히 표시
2) 뷰어/팝업 문구 한글 정리 (인코딩 문제로 깨진 텍스트 교체)
3) 내보내기 후 뷰어 재로딩 경로 재검증 (현재 overridePdfBuffer + cache-busting 적용됨)

파일 참고(중요):
- electron/main.js
- electron/preload.js
- src/App.jsx
- src/components/ControlsPanel.jsx
- src/components/PreviewPanel.jsx
- src/components/ViewerPanel.jsx

검증 체크리스트:
- dev 실행 후 PDF 열기 → 다문서/첨부 2개 이상 시 1회 팝업
- 선택 페이지 내보내기 → 완료 후 원본이 수정된 상태로 즉시 재렌더
- 엑셀 경로/사업자번호 입력 → 조회 → 드라이런 → 커밋 → 다시 조회로 상태 확인

부가 작업(선택):
- 오류 UX 및 경고 토스트 정리
- Python OCR 연동 여부 결정 및 IPC 스켈레톤 추가
```

---

문의/메모
- 다음 단계에서 ControlsPanel 연동을 먼저 마치면 전체 사용자 플로우가 닫힙니다.
- 뷰어 메시지/한글 문자열을 한번에 정리할 타이밍을 잡아주세요.

