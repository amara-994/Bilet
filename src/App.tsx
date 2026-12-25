import { useEffect, useMemo, useState } from 'react';
import { BookOpen, Search, LayoutDashboard, Library, FileText, ClipboardList, Settings, LogOut, Plus, Upload, Moon, Sun, Menu, X, Globe, GraduationCap, CalendarDays, Trash2, CheckCircle2, FileUp, FolderOpen } from 'lucide-react';
import { API_URL, supabase } from './lib';

type Question = { id: string; prompt: string; options: string[]; correct: number };
type Test = { id: string; title: string; subject: string; questions: Question[] };
type Note = { id: string; title: string; subject: string; category: string; content: string; created_at?: string };
type SearchResult = { title: string; url: string; description: string };

const demoNotes: Note[] = [
  { id: 'demo1', title: 'Введение в биологию', subject: 'Биология', category: 'Лекции', content: 'Биология — наука о живых организмах, их строении, функциях, развитии и взаимодействии со средой.' },
  { id: 'demo2', title: 'История: основные даты', subject: 'История', category: 'Подготовка к экзамену', content: 'Историческая хронология помогает упорядочить события и выявлять причинно-следственные связи.' }
];

export default function App() {
  const [user, setUser] = useState<any>(null);
  const [authLoading, setAuthLoading] = useState(!!supabase);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [notes, setNotes] = useState<Note[]>(demoNotes);
  const [tests, setTests] = useState<Test[]>([]);
  const [active, setActive] = useState('dashboard');
  const [dark, setDark] = useState(localStorage.getItem('bilet-theme') === 'dark');
  const [sidebar, setSidebar] = useState(false);
  const [query, setQuery] = useState('');
  const [webResults, setWebResults] = useState<SearchResult[]>([]);\n  const [webSuggestions, setWebSuggestions] = useState<string[]>([]);
  const [searching, setSearching] = useState(false);
  const [notice, setNotice] = useState('');
  const [selectedNote, setSelectedNote] = useState<Note | null>(null);
  const [fileBusy, setFileBusy] = useState(false);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteSubject, setNoteSubject] = useState('');
  const [noteCategory, setNoteCategory] = useState('Мои материалы');
  const [noteContent, setNoteContent] = useState('');
  const [testTitle, setTestTitle] = useState('');
  const [testSubject, setTestSubject] = useState('');
  const [questions, setQuestions] = useState<Question[]>([]);
  const [qPrompt, setQPrompt] = useState('');
  const [qOptions, setQOptions] = useState('Вариант 1\\nВариант 2');
  const [qCorrect, setQCorrect] = useState(0);
  const [runningTest, setRunningTest] = useState<Test | null>(null);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [examMonth, setExamMonth] = useState(new Date().getMonth());

  useEffect(() => {
    if (!supabase) { setAuthLoading(false); return; }
    supabase.auth.getSession().then(({ data }) => { setUser(data.session?.user ?? null); setAuthLoading(false); });
    const { data } = supabase.auth.onAuthStateChange((_event, session) => setUser(session?.user ?? null));
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!supabase || !user) return;
    supabase.from('notes').select('*').order('created_at', { ascending: false }).then(({ data, error }) => {
      if (error) setNotice(error.message); else if (data) setNotes(data as Note[]);
    });
    supabase.from('tests').select('*').order('created_at', { ascending: false }).then(({ data }) => {
      if (data) setTests(data.map((r: any) => ({ id: r.id, title: r.title, subject: r.subject, questions: r.questions })));
    });
  }, [user]);

  useEffect(() => { localStorage.setItem('bilet-theme', dark ? 'dark' : 'light'); }, [dark]);

  useEffect(() => {
    if (!user || query.trim().length < 2) { setWebSuggestions([]); return; }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(`${API_URL}/api/suggest?q=${encodeURIComponent(query)}`, { signal: controller.signal });
        const data = await response.json();
        if (response.ok) setWebSuggestions(data.suggestions || []);
      } catch { /* suggestions are optional; Enter still performs full search */ }
    }, 280);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [query, user]);

  const allMatches = useMemo(() => {
    const q = query.trim().toLocaleLowerCase();
    if (!q) return [];
    return notes.filter(n => [n.title,n.subject,n.category,n.content].join(' ').toLocaleLowerCase().includes(q))
      .slice(0, 7);
  }, [query, notes]);

  async function signIn(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase) { setNotice('Сначала настрой Supabase в переменных окружения.'); return; }
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setNotice(error?.message || 'Вход выполнен.');
  }
  async function signUp() {
    if (!supabase) { setNotice('Сначала настрой Supabase в переменных окружения.'); return; }
    const { error } = await supabase.auth.signUp({ email, password });
    setNotice(error?.message || 'Проверь почту для подтверждения регистрации.');
  }
  async function signOut() { await supabase?.auth.signOut(); setUser(null); }

  async function saveNote(note: Note) {
    if (supabase && user) {
      const { data, error } = await supabase.from('notes').insert({ title: note.title, subject: note.subject, category: note.category, content: note.content, user_id: user.id }).select().single();
      if (error) { setNotice(error.message); return; }
      setNotes(prev => [data as Note, ...prev]);
    } else setNotes(prev => [{ ...note, id: crypto.randomUUID() }, ...prev]);
    setNoteTitle(''); setNoteSubject(''); setNoteContent(''); setNotice('Материал сохранён.');
    setActive('library');
  }

  async function uploadFile(file?: File) {
    if (!file) return;
    setFileBusy(true); setNotice('');
    try {
      const form = new FormData(); form.append('file', file);
      const response = await fetch(`${API_URL}/api/extract`, { method: 'POST', body: form });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Не удалось прочитать файл');
      setNoteTitle(file.name.replace(/\.[^.]+$/, '')); setNoteContent(data.text); setActive('create-note');
      setNotice(`Текст извлечён: ${data.pages ? data.pages + ' страниц' : 'документ прочитан'}. Проверь его и сохрани материал.`);
    } catch (e: any) { setNotice(e.message); }
    finally { setFileBusy(false); }
  }

  async function internetSearch() {
    if (!query.trim()) return;
    setSearching(true); setWebResults([]);
    try {
      const r = await fetch(`${API_URL}/api/search?q=${encodeURIComponent(query)}`);
      const d = await r.json(); if (!r.ok) throw new Error(d.error || 'Поиск недоступен');
      setWebResults(d.results || []); setActive('search');
    } catch (e: any) { setNotice(e.message); setActive('search'); }
    finally { setSearching(false); }
  }

  function addQuestion() {
    const opts = qOptions.split('\\n').map(s => s.trim()).filter(Boolean);
    if (!qPrompt.trim() || opts.length < 2 || qCorrect >= opts.length) { setNotice('Добавь вопрос и минимум два варианта ответа.'); return; }
    setQuestions(prev => [...prev, { id: crypto.randomUUID(), prompt: qPrompt, options: opts, correct: qCorrect }]);
    setQPrompt(''); setQOptions('Вариант 1\\nВариант 2'); setQCorrect(0);
  }
  async function saveTest() {
    if (!testTitle.trim() || !questions.length) { setNotice('Укажи название теста и добавь хотя бы один вопрос.'); return; }
    const t: Test = { id: crypto.randomUUID(), title: testTitle, subject: testSubject, questions };
    if (supabase && user) {
      const { data, error } = await supabase.from('tests').insert({ title: t.title, subject: t.subject, questions: t.questions, user_id: user.id }).select().single();
      if (error) { setNotice(error.message); return; } t.id = data.id;
    }
    setTests(prev => [t, ...prev]); setQuestions([]); setTestTitle(''); setTestSubject(''); setActive('tests'); setNotice('Тест сохранён.');
  }
  async function finishTest() {
    if (!runningTest) return;
    const score = runningTest.questions.filter(q => answers[q.id] === q.correct).length;
    if (supabase && user) await supabase.from('attempts').insert({ user_id: user.id, test_id: runningTest.id, score, total: runningTest.questions.length, answers });
    setNotice(`Результат: ${score} из ${runningTest.questions.length}. Попытка сохранена, если выполнен вход.`);
    setRunningTest(null); setAnswers({});
  }

  const nav = [
    ['dashboard','Главная',LayoutDashboard],['library','Моя библиотека',Library],['create-note','Новый материал',FileText],
    ['tests','Мои тесты',ClipboardList],['create-test','Создать тест',Plus],['exam','Экзамен',GraduationCap],['search','Поиск в интернете',Globe]
  ] as const;
  const monthName = new Date(2026, examMonth, 1).toLocaleString('ru-RU', { month: 'long' });
  const title = nav.find(n => n[0] === active)?.[1] || 'Билет';

  if (authLoading) return <div className="loading">Загружаем «Билет»…</div>;
  if (!user && supabase) return <main className="auth-page"><section className="auth-card"><div className="brand-mark">Б</div><h1>Билет</h1><p>Твоё пространство для учёбы</p><form onSubmit={signIn}><input type="email" placeholder="Электронная почта" value={email} onChange={e=>setEmail(e.target.value)} required/><input type="password" placeholder="Пароль" value={password} onChange={e=>setPassword(e.target.value)} required/><button className="primary full">Войти</button></form><button className="text-button" onClick={signUp}>Создать аккаунт</button>{notice && <small>{notice}</small>}</section></main>;

  return <div className={dark ? 'app dark' : 'app'}>
    <aside className={sidebar ? 'sidebar open' : 'sidebar'}>
      <div className="brand"><div className="brand-mark">Б</div><div><b>Билет</b><small>ПРОСТРАНСТВО ДЛЯ УЧЁБЫ</small></div><button className="mobile-close" onClick={()=>setSidebar(false)}><X/></button></div>
      <div className="nav-label">РАБОЧЕЕ ПРОСТРАНСТВО</div>
      {nav.map(([id,label,Icon]) => <button key={id} className={active===id?'nav-item selected':'nav-item'} onClick={()=>{setActive(id);setSidebar(false);}}><Icon size={18}/>{label}</button>)}
      <div className="sidebar-bottom"><button className="nav-item" onClick={()=>setDark(!dark)}>{dark?<Sun size={18}/>:<Moon size={18}/>} {dark?'Светлая тема':'Тёмная тема'}</button>{user && <button className="nav-item" onClick={signOut}><LogOut size={18}/>Выйти</button>}<small>Билет · Учись в своём темпе</small></div>
    </aside>
    <main className="main">
      <header className="topbar"><button className="menu-toggle" onClick={()=>setSidebar(true)}><Menu/></button><div><h1>{title}</h1><p>Добро пожаловать в твоё учебное пространство</p></div><div className="top-actions"><div className="global-search"><Search size={17}/><input value={query} onChange={e=>setQuery(e.target.value)} onKeyDown={e=>e.key==='Enter'&&internetSearch()} placeholder="Поиск по библиотеке и интернету…"/>{query && <button onClick={()=>setQuery('')}><X size={15}/></button>}<button onClick={internetSearch} aria-label="Искать в интернете"><Globe size={17}/></button>{query && <div className="suggestions">{allMatches.map(n=><button key={n.id} onClick={()=>{setSelectedNote(n);setActive('library');setQuery('');}}><FileText size={15}/><span><b>{n.title}</b><small>{n.subject} · Моя библиотека</small></span></button>)} {webSuggestions.map((item,i)=><button key={`web-${i}`} onClick={()=>{setQuery(item);setWebSuggestions([]);}}><Globe size={15}/><span><b>{item}</b><small>Поиск в интернете</small></span></button>)}{allMatches.length===0&&webSuggestions.length===0&&<small>Подсказок пока нет. Нажми Enter для поиска в интернете.</small>}</div>}</div><div className="avatar">{user?.email?.[0]?.toUpperCase() || 'Г'}</div></div></header>
      {notice && <div className="notice" onClick={()=>setNotice('')}>{notice}<button><X size={14}/></button></div>}
      {active==='dashboard' && <><section className="welcome"><div><span className="eyebrow">ТВОЙ ПЛАН НА СЕГОДНЯ</span><h2>Знания складываются<br/>из маленьких шагов.</h2><p>Загружай материалы, создавай билеты и готовься к экзаменам.</p></div><div className="welcome-icon"><BookOpen size={54}/></div></section><section className="stats-grid"><Stat label="Материалы" value={notes.length} icon={<Library/>}/><Stat label="Тесты" value={tests.length} icon={<ClipboardList/>}/><Stat label="Вопросы" value={tests.reduce((a,t)=>a+t.questions.length,0)} icon={<CheckCircle2/>}/><Stat label="Экзамен" value="Месяц" icon={<CalendarDays/>}/></section><div className="content-grid"><section className="panel"><div className="panel-head"><h3>Недавно добавлено</h3><button className="text-button" onClick={()=>setActive('library')}>Вся библиотека</button></div>{notes.slice(0,4).map(n=><button className="material-row" key={n.id} onClick={()=>{setSelectedNote(n);setActive('library')}}><div className="file-icon"><FileText/></div><span><b>{n.title}</b><small>{n.subject || 'Без предмета'} · {n.category}</small></span><span className="arrow">›</span></button>)}</section><section className="panel"><div className="panel-head"><h3>Быстрые действия</h3></div><button className="action-tile" onClick={()=>document.getElementById('quick-upload')?.click()}><Upload/><span><b>Загрузить материал</b><small>PDF, DOCX или TXT</small></span></button><button className="action-tile" onClick={()=>setActive('create-test')}><Plus/><span><b>Создать тест</b><small>Добавь свои вопросы и ответы</small></span></button><button className="action-tile" onClick={()=>setActive('exam')}><GraduationCap/><span><b>Общий экзамен</b><small>Проверь знания по темам</small></span></button><input id="quick-upload" hidden type="file" accept=".pdf,.docx,.txt" onChange={e=>uploadFile(e.target.files?.[0])}/></section></div></>}
      {active==='library' && <section className="panel"><div className="panel-head"><h3>Моя библиотека</h3><button className="primary" onClick={()=>setActive('create-note')}><Plus size={16}/>Добавить</button></div>{selectedNote ? <><button className="text-button" onClick={()=>setSelectedNote(null)}>← Назад к материалам</button><h2>{selectedNote.title}</h2><p className="muted">{selectedNote.subject} · {selectedNote.category}</p><article className="document-text">{selectedNote.content}</article></> : notes.map(n=><div className="material-row" key={n.id}><button className="material-open" onClick={()=>setSelectedNote(n)}><div className="file-icon"><FileText/></div><span><b>{n.title}</b><small>{n.subject || 'Без предмета'} · {n.category}</small></span></button><button className="icon-button" onClick={()=>setSelectedNote(n)}><FolderOpen/></button></div>)}</section>}
      {active==='create-note' && <section className="panel form-panel"><h3>Новый материал</h3><label>Название<input value={noteTitle} onChange={e=>setNoteTitle(e.target.value)} placeholder="Например, Лекция 1"/></label><label>Предмет<input value={noteSubject} onChange={e=>setNoteSubject(e.target.value)} placeholder="Биология, история…"/></label><label>Категория<input value={noteCategory} onChange={e=>setNoteCategory(e.target.value)} placeholder="Лекции, экзамен…"/></label><label>Текст материала<textarea rows={13} value={noteContent} onChange={e=>setNoteContent(e.target.value)} placeholder="Вставь текст или сначала загрузи файл…"/></label><div className="button-row"><label className="upload-button"><FileUp/>Загрузить файл<input type="file" accept=".pdf,.docx,.txt" onChange={e=>uploadFile(e.target.files?.[0])}/></label><button className="primary" disabled={!noteTitle.trim()||!noteContent.trim()} onClick={()=>saveNote({id:'',title:noteTitle,subject:noteSubject,category:noteCategory,content:noteContent})}>Сохранить материал</button></div>{fileBusy&&<small>Читаем файл…</small>}</section>}
      {active==='create-test' && <section className="panel form-panel"><h3>Конструктор теста</h3><p className="muted">Создавай вопросы самостоятельно. Сайт проверит ответы автоматически.</p><label>Название теста<input value={testTitle} onChange={e=>setTestTitle(e.target.value)} placeholder="Например, Биология — тема 1"/></label><label>Предмет<input value={testSubject} onChange={e=>setTestSubject(e.target.value)} placeholder="Предмет"/></label><div className="question-builder"><h4>Новый вопрос</h4><label>Текст вопроса<input value={qPrompt} onChange={e=>setQPrompt(e.target.value)} placeholder="Введи вопрос"/></label><label>Варианты ответов (каждый с новой строки)<textarea rows={4} value={qOptions} onChange={e=>setQOptions(e.target.value)}/></label><label>Номер правильного ответа<select value={qCorrect} onChange={e=>setQCorrect(Number(e.target.value))}>{qOptions.split('\\n').filter(x=>x.trim()).map((o,i)=><option value={i} key={i}>{i+1}. {o}</option>)}</select></label><button className="secondary" onClick={addQuestion}><Plus size={16}/>Добавить вопрос</button></div>{questions.map((q,i)=><div className="question-preview" key={q.id}><b>{i+1}. {q.prompt}</b><small>{q.options.length} вариантов · правильный: {q.options[q.correct]}</small><button className="icon-button" onClick={()=>setQuestions(p=>p.filter(x=>x.id!==q.id))}><Trash2/></button></div>)}<button className="primary" onClick={saveTest} disabled={!testTitle.trim()||!questions.length}>Сохранить тест ({questions.length})</button></section>}
      {active==='tests' && <section className="panel"><div className="panel-head"><h3>Мои тесты</h3><button className="primary" onClick={()=>setActive('create-test')}><Plus/>Создать тест</button></div>{tests.length===0?<p className="muted">Пока нет тестов. Создай первый самостоятельно.</p>:tests.map(t=><div className="test-row" key={t.id}><div><b>{t.title}</b><small>{t.subject} · {t.questions.length} вопросов</small></div><button className="primary" onClick={()=>{setRunningTest(t);setAnswers({});}}>Пройти</button></div>)}</section>}
      {runningTest && <div className="modal-backdrop"><section className="modal"><button className="modal-close" onClick={()=>setRunningTest(null)}><X/></button><h2>{runningTest.title}</h2>{runningTest.questions.map((q,i)=><div className="quiz-question" key={q.id}><b>{i+1}. {q.prompt}</b>{q.options.map((o,j)=><label className="answer-option" key={j}><input type="radio" name={q.id} checked={answers[q.id]===j} onChange={()=>setAnswers(p=>({...p,[q.id]:j}))}/>{o}</label>)}</div>)}<button className="primary full" onClick={finishTest}>Завершить тест и проверить</button></section></div>}
      {active==='exam' && <section className="content-grid"><div className="panel"><div className="panel-head"><h3>Общий экзамен</h3><CalendarDays/></div><p className="muted">Экзамен по выбранным темам в конце месяца. Пока запуск можно выполнить вручную.</p><div className="month-switch"><button onClick={()=>setExamMonth(m=>m-1)}>‹</button><b>{monthName}</b><button onClick={()=>setExamMonth(m=>m+1)}>›</button></div><p>Тестов в библиотеке: <b>{tests.length}</b></p><button className="primary" disabled={!tests.length} onClick={()=>{const merged:Test={id:'monthly',title:'Общий экзамен',subject:'Все предметы',questions:tests.flatMap(t=>t.questions)};setRunningTest(merged);setAnswers({});}}>Начать общий экзамен</button></div><div className="panel"><h3>Как это работает</h3><p className="muted">Добавляй тесты по предметам. Общий экзамен объединит все их вопросы в одну попытку. Автоматический запуск в последний день месяца и напоминания можно добавить отдельным этапом.</p></div></section>}
      {active==='search' && <section className="panel"><h3>Результаты поиска в интернете</h3><p className="muted">Запрос: {query}</p>{searching&&<p>Ищем…</p>}{webResults.map((r,i)=><article className="web-result" key={i}><a href={r.url} target="_blank" rel="noreferrer">{r.title}</a><p>{r.description}</p><small>{r.url}</small></article>)}{!searching&&!webResults.length&&<p className="muted">Результатов пока нет. Проверь подключение поискового сервиса.</p>}</section>}
    </main>
  </div>;
}

function Stat({label,value,icon}:{label:string;value:string|number;icon:React.ReactNode}) { return <div className="stat-card"><div className="stat-icon">{icon}</div><span>{label}</span><b>{value}</b></div>; }
