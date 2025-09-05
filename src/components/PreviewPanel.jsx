// src/components/PreviewPanel.jsx
import React from 'react';

const STATUS_COLOR = {
  '최신': '#22c55e',
  '1년 경과': '#3b82f6',
  '1년 이상 경과': '#9ca3af',
  '미지정': '#9ca3af',
};

function Dot({ status }) {
  const color = STATUS_COLOR[status] || '#9ca3af';
  return <span title={status} style={{
    display: 'inline-block', width: 8, height: 8, borderRadius: 999, background: color, marginRight: 8
  }}/>;
}

function KV({ label, value, status, address }) {
  return (
    <tr>
      <td className="kv-key">{label}</td>
      <td className="kv-val">
        <Dot status={status}/>{value || <span style={{color:'#9ca3af'}}>—</span>}
      </td>
      <td className="kv-addr" title="셀 주소">{address}</td>
    </tr>
  );
}

function DiffRow({ d }) {
  return (
    <tr>
      <td className="kv-key">{d.label}</td>
      <td className="kv-addr">{d.address}</td>
      <td>{d.beforeValue || '—'}</td>
      <td>{d.beforeColor}</td>
      <td>{d.afterValue || '—'}</td>
      <td>{d.afterColor}</td>
    </tr>
  );
}

export default function PreviewPanel({
  activeTab, findRes, labels, updates, setUpdates, dryRun, loading, error
}) {
  if (activeTab !== 'business') {
    return <div className="panel preview-panel"><p>해당 탭에서는 미리보기가 없습니다.</p></div>;
  }

  return (
    <div className="panel preview-panel" style={{display:'flex',flexDirection:'column',gap:12}}>
      <h3 style={{margin:0}}>업체 상세(조회 결과) / 변경 미리보기</h3>

      {/* 조회 결과 표 */}
      <div style={{border:'1px solid #e5e7eb',borderRadius:8,overflow:'hidden'}}>
        <table style={{width:'100%',borderCollapse:'separate',borderSpacing:0,fontSize:14}}>
          <tbody>
            {!findRes?.found && (
              <tr><td style={{padding:12,color:'#6b7280'}}>좌측 상단에서 조회해 주세요.</td></tr>
            )}
            {findRes?.found && labels.map((label, i) => {
              const f = findRes.fields[label];
              return <KV key={i} label={label} value={f.value} status={f.color} address={f.address} />;
            })}
          </tbody>
        </table>
      </div>

      {/* 변경값 입력(센터에 간단 입력, 우측 Controls에서도 가능하지만 여기서도 바로 수정 가능) */}
      {findRes?.found && (
        <div style={{display:'grid',gridTemplateColumns:'160px 1fr',gap:8}}>
          {labels.map((label) => (
            <React.Fragment key={label}>
              <div style={{padding:'6px 4px',color:'#374151',fontWeight:600}}>{label}</div>
              <input
                value={updates[label] ?? ''}
                placeholder={findRes.fields[label]?.value ?? ''}
                onChange={e => setUpdates(s => ({...s, [label]: e.target.value}))}
                style={{padding:8,border:'1px solid #e5e7eb',borderRadius:8}}
              />
            </React.Fragment>
          ))}
        </div>
      )}

      {/* 드라이런 결과 표 */}
      <div style={{border:'1px solid #e5e7eb',borderRadius:8,overflow:'hidden'}}>
        <div style={{padding:'8px 12px',background:'#fafafa',borderBottom:'1px solid #e5e7eb',fontWeight:600}}>
          변경 전/후 미리보기
        </div>
        {!dryRun?.diff?.length ? (
          <div style={{padding:12,color:'#6b7280'}}>미리보기 없음. 우측에서 “미리보기 생성”을 눌러주세요.</div>
        ) : (
          <div style={{overflowX:'auto'}}>
            <table style={{width:'100%',borderCollapse:'separate',borderSpacing:0,fontSize:14}}>
              <thead>
                <tr style={{background:'#fafafa'}}>
                  <th className="kv-key">라벨</th>
                  <th className="kv-addr">주소</th>
                  <th>이전값</th>
                  <th>이전상태</th>
                  <th>이후값</th>
                  <th>이후상태</th>
                </tr>
              </thead>
              <tbody>
                {dryRun.diff.map((d, i) => <DiffRow key={i} d={d} />)}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {error && <div style={{padding:10,border:'1px solid #fecaca',background:'#fee2e2',color:'#991b1b',borderRadius:8}}>{error}</div>}
      {loading && <div style={{color:'#6b7280'}}>조회 중…</div>}
    </div>
  );
}
