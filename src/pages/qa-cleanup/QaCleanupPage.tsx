import React,{ useEffect,useMemo,useRef,useState } from 'react';
import { AlertTriangle, Archive, RefreshCw, RotateCcw, ShieldCheck } from 'lucide-react';
import { readQaCleanup, previewQaCleanup, applyQaCleanup, type QaScope } from './qaCleanupApi';
import { QA_TYPES, QA_PAGE_SIZE, QA_BATCH_LIMIT, qaIdentity, qaImpact, qaTypeLabel, qaReasonLabel, buildQaSelection,
  type QaAction, type QaEntityType, type QaPreview, type QaRow, type QaState } from './qaCleanupModel';

const btn='inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold border focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] disabled:opacity-50 disabled:cursor-not-allowed';
const neutral=btn+' border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)]';
const primary=btn+' border-[#1A5C38] bg-[#1A5C38] text-white';
const panel='rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4';
const dependencyLabels:Record<string,string>={reports:'Laporan terkait',photos:'Foto',treatment:'Catatan pekerjaan',riskEvents:'Catatan risiko',
  openReports:'Pekerjaan belum selesai',unverifiedResponsibilities:'Tanggung jawab belum terverifikasi',unverifiedOrOpenReports:'Laporan belum diverifikasi atau belum selesai',
  directoryOnly:'Profil pelanggan Fieldwork (bukan ERP)'};

function Dependencies({row}:{row:QaRow}) {
  return <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-[var(--text-secondary)]">
    {Object.entries(row.dependencies).map(([k,v])=><span key={k}>{dependencyLabels[k]??k}: <strong>{v}</strong></span>)}
  </div>;
}

export function QaCleanupPage({companyId,actorId,onChanged,onReportDetail}:{companyId:string;actorId:string;onChanged:()=>void;onReportDetail?:(id:string)=>void}) {
  const scope=useMemo<QaScope>(()=>({companyId,actorId}),[companyId,actorId]);
  const [state,setState]=useState<QaState>('ACTIVE');
  const [filter,setFilter]=useState<QaEntityType|'ALL'>('ALL');
  const [page,setPage]=useState(0);
  const [epoch,setEpoch]=useState(0);
  const [rows,setRows]=useState<QaRow[]>([]);
  const [total,setTotal]=useState(0);
  const [selected,setSelected]=useState<Set<string>>(new Set());
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [preview,setPreview]=useState<QaPreview|null>(null);
  const [ack,setAck]=useState(false);
  const live=useRef(true);
  const opInFlight=useRef(false);
  useEffect(()=>{live.current=true;return ()=>{live.current=false}},[]);
  const action:QaAction=state==='ACTIVE'?'archive':'restore';
  const disable=busy||loading||!!preview;
  useEffect(()=>{
    let alive=true;
    setLoading(true);setError('');setRows([]);setSelected(new Set());setPreview(null);setAck(false);
    readQaCleanup(scope,state,filter,page*QA_PAGE_SIZE).then(data=>{
      if(!alive)return;
      if(page>0&&data.total<=page*QA_PAGE_SIZE){setPage(Math.max(0,Math.ceil(data.total/QA_PAGE_SIZE)-1));return;}
      setRows(data.items);setTotal(data.total);
    }).catch(e=>{if(alive){setError(e instanceof Error?e.message:'Data uji tidak tersedia.');setTotal(0);}})
      .finally(()=>{if(alive)setLoading(false)});
    return ()=>{alive=false};
  },[scope,state,filter,page,epoch]);

  const clearPreview=()=>{setPreview(null);setAck(false);setError('')};
  const beginPreview=async ()=>{
    if(opInFlight.current)return;opInFlight.current=true;setBusy(true);setError('');setNotice('');
    try {
      const selection=buildQaSelection(rows,selected,state);
      const next=await previewQaCleanup(scope,action,selection);
      if(live.current){setPreview(next);setAck(false);}
    } catch(e){if(live.current)setError(e instanceof Error?e.message:'Pratinjau belum dapat dibuat.');}
    finally{opInFlight.current=false;if(live.current)setBusy(false)}
  };
  const apply=async ()=>{
    if(!preview||!ack||opInFlight.current)return;opInFlight.current=true;setBusy(true);setError('');
    try {
      const result=await applyQaCleanup(scope,preview);
      if(!live.current)return;
      setNotice(result.items.length+' data uji berhasil '+(result.action==='archive'?'diarsipkan atau dinonaktifkan':'dipulihkan')+'. Riwayat sumber tetap tersimpan.');
      setPreview(null);setAck(false);setSelected(new Set());setEpoch(x=>x+1);onChanged();
    } catch(e){if(live.current)setError(e instanceof Error?e.message:'Hasil perubahan belum terkonfirmasi.');}
    finally{opInFlight.current=false;if(live.current)setBusy(false)}
  };

  const eligible=rows.filter(r=>r.eligible);
  function toggle(row:QaRow,checked:boolean){
    if(disable||!row.eligible)return;
    setSelected(prev=>{
      const next=new Set(prev);const id=qaIdentity(row);
      if(checked&&next.size<QA_BATCH_LIMIT)next.add(id);
      if(!checked)next.delete(id);
      return next;
    });
  }
  return <div className="space-y-4 w-full min-w-0">
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="text-xl font-bold text-[var(--text-primary)] flex items-center gap-2"><Archive className="shrink-0" size={20}/> Kelola Data Uji</h1>
        <p className="text-sm text-[var(--text-secondary)] mt-1">Arsipkan atau pulihkan data pengujian yang telah disetujui pemilik data.</p>
      </div>
      <button type="button" className={neutral} disabled={busy||!!preview} onClick={()=>{setNotice('');setEpoch(x=>x+1)}}><RefreshCw size={16}/> Muat ulang</button>
    </header>
    <div className={panel+' flex gap-3'}><ShieldCheck className="shrink-0 text-[var(--accent-text)]" size={22}/>
      <div className="text-sm space-y-1">
        <p className="font-semibold">Tidak ada penghapusan permanen.</p>
        <p className="text-[var(--text-secondary)]">Hanya data dengan ID yang telah disetujui pemilik data yang dapat dipilih. Arsip laporan atau proyek hanya menyembunyikannya dari daftar Admin Fieldwork; data ERP, PDF, foto, dan riwayat teknisi tetap tersimpan. Menonaktifkan akun teknisi uji juga menonaktifkan akun tersebut di ERP.</p>
      </div>
    </div>
    {error&&<div role="alert" className={panel+' flex gap-2'}><AlertTriangle size={18} className="shrink-0"/><p className="text-sm break-words">{error}</p></div>}
    {notice&&<p role="status" className={panel+' text-sm font-medium'}>{notice}</p>}
    <section className={panel+' space-y-3'} aria-busy={loading||busy}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2" aria-label="Status data uji">
          <button type="button" className={state==='ACTIVE'?primary:neutral} disabled={busy||!!preview} aria-pressed={state==='ACTIVE'} onClick={()=>{setPage(0);setState('ACTIVE');setNotice('')}}>Aktif</button>
          <button type="button" className={state==='ARCHIVED'?primary:neutral} disabled={busy||!!preview} aria-pressed={state==='ARCHIVED'} onClick={()=>{setPage(0);setState('ARCHIVED');setNotice('')}}>Arsip</button>
        </div>
        <label className="flex items-center gap-2 text-sm">Jenis data
          <select value={filter} disabled={busy||!!preview} onChange={e=>{setFilter(e.target.value as QaEntityType|'ALL');setPage(0);setNotice('')}}
            className="min-h-11 rounded-lg px-3 border border-[var(--border-subtle)] bg-[var(--bg-primary)] text-[var(--text-primary)]">
            <option value="ALL">Semua jenis</option>{QA_TYPES.map(t=><option key={t} value={t}>{qaTypeLabel[t]}</option>)}
          </select>
        </label>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-[var(--text-secondary)]">{loading?'Memuat daftar…':total+' data uji terdaftar'} · {selected.size} terpilih (maks. {QA_BATCH_LIMIT} data sekali proses)</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={neutral} disabled={disable||eligible.length===0} onClick={()=>setSelected(new Set(eligible.slice(0,QA_BATCH_LIMIT).map(qaIdentity)))}>Pilih {Math.min(eligible.length,QA_BATCH_LIMIT)} pada halaman</button>
          <button type="button" className={neutral} disabled={disable||!selected.size} onClick={()=>setSelected(new Set())}>Batalkan pilihan</button>
        </div>
      </div>
      {loading?<p role="status" className="py-8 text-center text-sm">Memuat data uji…</p>:!error&&!rows.length?<div className="text-center py-8 space-y-2">
        <p className="font-semibold">{state==='ACTIVE'?'Belum ada data uji aktif yang cocok.':'Belum ada arsip data uji yang cocok.'}</p>
        <p className="text-sm text-[var(--text-secondary)]">Hanya data yang telah didaftarkan oleh pemilik data yang tampil di sini. Ubah filter bila diperlukan.</p>
      </div>:<ul className="divide-y divide-[var(--border-subtle)]" aria-label="Daftar data uji">{rows.map(row=>{
        const id=qaIdentity(row),checked=selected.has(id);
        return <li key={id} className="py-3 flex gap-3 items-start min-w-0">
          <label className="min-h-11 min-w-11 flex items-center justify-center shrink-0">
            <input className="h-5 w-5 accent-[#1A5C38]" type="checkbox" checked={checked} disabled={disable||!row.eligible||(!checked&&selected.size>=QA_BATCH_LIMIT)}
             onChange={e=>toggle(row,e.target.checked)} aria-label={'Pilih '+row.label}/>
          </label>
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap gap-2 items-baseline"><strong className="text-sm break-words">{row.label}</strong>
              <span className="text-xs rounded-lg border border-[var(--border-subtle)] px-2 py-1">{qaTypeLabel[row.entityType]}</span></div>
            <details className="text-xs text-[var(--text-secondary)]">
              <summary className="cursor-pointer min-h-8 py-1 font-medium">Rincian ID data</summary>
              <p className="break-all">ID: {row.entityId}</p>
              <p className="break-words">Kode pengujian: {row.runLabel} · Versi data: {row.revision}</p>
            </details>
            <Dependencies row={row}/>
            {!row.eligible&&<p className="text-xs font-semibold">{qaReasonLabel(row.reason)}</p>}
          </div>
          {row.entityType==='REPORT'&&onReportDetail&&<button type="button" className={neutral} disabled={busy||!!preview} onClick={()=>onReportDetail(row.entityId)}>Detail</button>}
        </li>
      })}</ul>}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-2 items-center">
          <button type="button" className={neutral} disabled={disable||page===0} onClick={()=>setPage(p=>p-1)}>Sebelumnya</button>
          <span className="text-sm">Hal. {page+1} / {Math.max(1,Math.ceil(total/QA_PAGE_SIZE))}</span>
          <button type="button" className={neutral} disabled={disable||(page+1)*QA_PAGE_SIZE>=total} onClick={()=>setPage(p=>p+1)}>Berikutnya</button>
        </div>
        <button type="button" className={primary} disabled={disable||selected.size===0} onClick={()=>void beginPreview()}>
          {action==='archive'?<Archive size={16}/>:<RotateCcw size={16}/>} Tinjau {action==='archive'?'pengarsipan':'pemulihan'} ({selected.size})
        </button>
      </div>
    </section>
    {preview&&<section className={panel+' space-y-3'} aria-label={preview.action==='archive'?'Pratinjau pengarsipan':'Pratinjau pemulihan'} aria-busy={busy}>
      <h2 className="font-bold text-lg">{preview.action==='archive'?'Pratinjau pengarsipan':'Pratinjau pemulihan'}</h2>
      <p className="text-sm text-[var(--text-secondary)]">Belum ada data yang berubah. Pratinjau berlaku lima menit. Saat dikonfirmasi, sistem memeriksa ulang semua data yang dipilih dan data terkait. Jika satu data berubah, seluruh proses dibatalkan.</p>
      <ul className="divide-y divide-[var(--border-subtle)]">{preview.items.map(row=><li key={qaIdentity(row)} className="py-2 space-y-1">
        <p className="font-semibold text-sm break-words">{row.label}</p><p className="text-xs text-[var(--text-secondary)] break-all">ID: {row.entityId} · Versi data: {row.revision}</p><p className="text-sm">{qaImpact(row.entityType,preview.action)}</p><Dependencies row={row}/>
      </li>)}</ul>
      <label className="flex items-center gap-3 min-h-11 text-sm">
        <input type="checkbox" className="h-5 w-5 shrink-0 accent-[#1A5C38]" checked={ack} disabled={busy} onChange={e=>setAck(e.target.checked)}/>
        Saya telah memeriksa ID data dan dampaknya terhadap data bersama ERP.
      </label>
      <div className="flex flex-wrap justify-end items-center gap-2">
        <button type="button" disabled={busy} className={neutral} onClick={clearPreview}>Tutup pratinjau</button>
        <button type="button" disabled={!ack||busy} className={primary} onClick={()=>void apply()}>{busy?'Memproses…':preview.action==='archive'?'Konfirmasi arsip / nonaktifkan':'Konfirmasi pulihkan'} ({preview.items.length})</button>
      </div>
      <p className="text-xs text-[var(--text-secondary)]">Jika jaringan bermasalah dan hasil belum diketahui, ulangi konfirmasi pada pratinjau yang sama. Perubahan tidak akan dijalankan dua kali.</p>
    </section>}
  </div>;
}
