import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Search } from 'lucide-react';

export interface TaskChoice { id: string; label: string; detail?: string }
export const TASK_PICKER_PAGE_SIZE = 10;
export const taskChoiceMatches = (choice: TaskChoice, search: string) =>
    [choice.label, choice.detail ?? ''].join(' ').toLocaleLowerCase('id-ID').includes(search.trim().toLocaleLowerCase('id-ID'));

export function taskChoicePage(choices: readonly TaskChoice[], search: string, requestedPage: number) {
    const matches = choices.filter(choice => taskChoiceMatches(choice, search));
    const totalPages = Math.max(1, Math.ceil(matches.length / TASK_PICKER_PAGE_SIZE));
    const page = Math.max(1, Math.min(requestedPage, totalPages));
    return { rows: matches.slice((page-1)*TASK_PICKER_PAGE_SIZE, page*TASK_PICKER_PAGE_SIZE), page, totalPages, total: matches.length };
}

export const taskInputClass = 'min-w-0 w-full min-h-11 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-sm text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-[var(--accent)] disabled:opacity-50';
export const taskSecondaryClass = 'min-h-11 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-tertiary)] disabled:opacity-50 disabled:cursor-not-allowed';
export const taskPrimaryClass = 'min-h-11 rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-50 disabled:cursor-not-allowed';

export function TaskPicker({ id, label, choices, value, onChange, disabled = false, initiallyOpen = false, placeholder, emptyMessage = 'Tidak ada hasil yang sesuai.', required = false }: {
    id: string; label: string; choices: readonly TaskChoice[]; value: string; onChange: (id: string) => void;
    disabled?: boolean; initiallyOpen?: boolean; placeholder: string; emptyMessage?: string; required?: boolean;
}) {
    const [open, setOpen] = useState(initiallyOpen);
    const [search, setSearch] = useState('');
    const [requestedPage, setPage] = useState(1);
    const trigger = useRef<HTMLButtonElement>(null);
    const searchRef = useRef<HTMLInputElement>(null);
    const selected = choices.find(choice => choice.id === value);
    const { rows, page, totalPages, total } = taskChoicePage(choices, search, requestedPage);
    useEffect(() => { if (open && !disabled) searchRef.current?.focus(); }, [open, disabled]);
    return <div className="min-w-0 space-y-1.5">
        <label id={id+'-label'} htmlFor={id} className="block text-sm font-semibold">{label}{required?' *':''}</label>
        <button ref={trigger} id={id} type="button" disabled={disabled} aria-expanded={open && !disabled} aria-controls={id+'-choices'} aria-labelledby={id+'-label '+id+'-value'}
            className={taskInputClass+' flex items-center justify-between gap-2 text-left'}
            onClick={() => { setOpen(v=>!v); setSearch(''); setPage(1); }}>
            <span id={id+'-value'} className="min-w-0 [overflow-wrap:anywhere]">{selected?.label ?? placeholder}</span><ChevronDown size={16} className="shrink-0" aria-hidden="true"/>
        </button>
        {open && !disabled && <section id={id+'-choices'} aria-label={'Daftar '+label.toLowerCase()} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-2 space-y-2">
            <div className="relative"><Search size={15} className="absolute left-3 top-3.5 text-[var(--text-secondary)]" aria-hidden="true"/>
                <input ref={searchRef} aria-label={'Cari '+label.toLowerCase()} placeholder={'Cari '+label.toLowerCase()+'...'} value={search} onKeyDown={e=>{if(e.key==="Enter")e.preventDefault();}} onChange={e=>{setSearch(e.target.value);setPage(1);}} className={taskInputClass+' pl-9'}/>
            </div>
            <ul className="max-h-[240px] overflow-y-auto divide-y divide-[var(--border-subtle)]">
                {rows.map(choice => <li key={choice.id}><button type="button" aria-pressed={value===choice.id} className="w-full min-h-11 flex items-center justify-between gap-3 rounded-md px-2 py-2 text-left hover:bg-[var(--bg-tertiary)] focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
                    onClick={()=>{onChange(choice.id);setOpen(false);setSearch('');setPage(1);trigger.current?.focus();}}>
                    <span className="min-w-0 [overflow-wrap:anywhere]"><span className="block text-sm font-semibold">{choice.label}</span>{choice.detail&&<span className="block text-xs text-[var(--text-secondary)]">{choice.detail}</span>}</span>
                    {value===choice.id&&<Check size={16} className="shrink-0 text-[var(--accent-text)]" aria-hidden="true"/>}
                </button></li>)}
            </ul>
            {total===0&&<p role="status" className="px-2 py-3 text-sm text-[var(--text-secondary)]">{emptyMessage}</p>}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
                <span aria-live="polite">{total} pilihan · Hal. {page}/{totalPages}</span>
                {totalPages>1&&<div className="flex gap-2"><button type="button" className={taskSecondaryClass} disabled={page===1} onClick={()=>setPage(page-1)}>Sebelumnya</button><button type="button" className={taskSecondaryClass} disabled={page===totalPages} onClick={()=>setPage(page+1)}>Berikutnya</button></div>}
            </div>
        </section>}
    </div>;
}
