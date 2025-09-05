# 프로젝트 인계 문서

## 개요
- 기존: Python + PySide 기반 Excel 수정 도구
- 현재: Electron + React + Node로 마이그레이션 중
- 목적: Excel 데이터를 불러와 미리보기 및 수정 → PDF/이미지 자료 확인 및 내보내기 → 엑셀 갱신

---

## 현재까지 구현된 내용

### 구조
- **프론트엔드 (React)**  
  - `App.jsx`, `ControlsPanel.jsx`, `ViewerPanel.jsx`, `PreviewPanel.jsx`, `TabButtons.jsx`
- **백엔드 (Electron main/preload + worker)**  
  - Excel 관련 IPC (`excel:find`, `excel:dryRunUpdate`, `excel:commitUpdate`)
  - 파일 열기 IPC (`file:open`) → PDF/이미지 base64 전송
  - PDF 내보내기 IPC (`pdf:exportAndDelete`)

### 주요 기능
1. **파일 열기**
   - 사용자 선택 → PDF/이미지를 `sourceFile` 상태로 저장
   - 이미지: 바로 dataUrl로 표시
   - PDF: pdf.js로 캔버스 렌더링

2. **Excel 처리**
   - 사업자번호 조회 (`find`)
   - 업데이트 미리보기 (`dryRunUpdate`)
   - 실제 저장 (`commitUpdate`)

3. **뷰어 편의 기능**
   - 확대/축소 (Ctrl+스크롤)
   - 이동 (드래그)
   - Shift+스크롤 → 좌우 이동
   - 일반 스크롤 → 상하 이동
   - 이미지: 회전
   - PDF: 페이지 네비게이션, 내보내기(+원본에서 삭제)

---

## 보완할 점
- **PDF 확대/축소 품질/안정성**
  - 현재 CSS transform 방식으로 개선 예정
  - 고배율에서 해상도 떨어짐 → 필요 시 하이브리드 렌더링 고려
- **PDF 내보내기**
  - 핸들러 등록/연결은 되었으나 실제 동작 테스트 필요
  - 내보낸 뒤 원본 파일 자동 리로드 로직 추가 필요
- **UI 개선**
  - 하단 썸네일 바, 확대 비율 표시 더 직관화 필요
  - PDF 다중 페이지 내보내기 지원 미구현
- **테스트/에러 처리**
  - 엑셀/파일 관련 에러 핸들링 강화
  - 대형 파일 처리 퍼포먼스 점검 필요

---

# 인계 프롬프트

다음은 새로운 세션에서 ChatGPT에게 그대로 붙여넣어 이어갈 수 있는 프롬프트입니다:

너는 Electron + React + Node.js 기반 Excel/문서 관리 툴 프로젝트의 협업 파트너야.
현재 프로젝트 상황은 다음과 같아:

기존 PySide 기반 Python GUI 앱을 Electron+React로 마이그레이션 중

Excel 데이터 조회/업데이트 기능은 IPC로 동작 (excel:find/dryRunUpdate/commitUpdate)

파일 열기 (file:open)으로 PDF/이미지 미리보기를 지원

뷰어(ViewerPanel)에 확대/축소, 스크롤 이동, 회전(이미지), 페이지 네비게이션(PDF), 내보내기 기능이 구현됨

PDF 내보내기(pdf:exportAndDelete)는 원본에서 페이지 삭제 + 백업까지 처리하도록 작성

현재 PDF 확대/축소는 CSS transform 방식으로 안정성 확보 중, 다만 고배율에서 화질 개선을 위해 pdf.js 재렌더링을 병행하는 하이브리드 방식이 필요할 수 있음

앞으로 해야 할 주요 작업:

PDF 확대/축소 로직 개선 (마우스 커서 기준 줌 / 하이브리드 렌더링 지원)

내보낸 뒤 원본 PDF를 다시 로드하는 로직 추가

PDF 다중 페이지 내보내기 기능

하단 썸네일 네비게이션 추가

에러 처리 및 UI 다듬기

내가 이어서 구현할 수 있도록 코드를 수정하거나 보완할 부분을 구체적으로 제안해줘.