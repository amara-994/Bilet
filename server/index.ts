import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import multer from 'multer';
import mammoth from 'mammoth';
import pdfParse from 'pdf-parse';
import { createClient } from '@supabase/supabase-js';

const app = express();
const port = Number(process.env.PORT || 8787);
const origin = process.env.CLIENT_ORIGIN || 'http://localhost:5173';
app.use(cors({ origin: origin.split(',').map(s => s.trim()), methods: ['GET','POST','OPTIONS'] }));
app.use(express.json({ limit: '2mb' }));
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 15 * 1024 * 1024 } });
const supabaseUrl = process.env.SUPABASE_URL;
const supabaseAnon = process.env.SUPABASE_ANON_KEY;
const supabase = supabaseUrl && supabaseAnon ? createClient(supabaseUrl, supabaseAnon) : null;

async function requireUser(req: express.Request, res: express.Response, next: express.NextFunction) {
  const token = req.headers.authorization?.replace(/^Bearer\\s+/i, '');
  if (!token || !supabase) return res.status(401).json({ error: 'Требуется вход в аккаунт.' });
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) return res.status(401).json({ error: 'Сессия недействительна. Войдите снова.' });
  (req as any).user = data.user;
  next();
}

app.get('/api/health', (_req, res) => res.json({ ok: true, service: 'Bilet API', ai: false }));

app.post('/api/extract', requireUser, upload.single('file'), async (req, res) => {
  try {
    const file = req.file;
    if (!file) return res.status(400).json({ error: 'Файл не получен.' });
    const name = file.originalname.toLowerCase();
    let text = '';
    if (name.endsWith('.pdf')) {
      const result = await pdfParse(file.buffer);
      text = result.text;
    } else if (name.endsWith('.docx')) {
      const result = await mammoth.extractRawText({ buffer: file.buffer });
      text = result.value;
    } else if (name.endsWith('.txt')) text = file.buffer.toString('utf8');
    else return res.status(415).json({ error: 'Поддерживаются только PDF, DOCX и TXT.' });
    if (!text.trim()) return res.status(422).json({ error: 'В файле не найден текст. Возможно, PDF состоит из сканов.' });
    return res.json({ text, pages: undefined, characters: text.length });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: 'Не удалось извлечь текст из файла.' });
  }
});


app.get('/api/suggest', requireUser, async (req, res) => {
  const q = String(req.query.q || '').trim();
  if (q.length < 2) return res.json({ suggestions: [] });
  const key = process.env.BRAVE_SEARCH_API_KEY;
  if (!key) return res.json({ suggestions: [] });
  try {
    const url = new URL('https://api.search.brave.com/res/v1/suggest/search');
    url.searchParams.set('q', q);
    const response = await fetch(url, { headers: { 'X-Subscription-Token': key, 'Accept': 'application/json' } });
    if (!response.ok) return res.json({ suggestions: [] });
    const data = await response.json() as any;
    return res.json({ suggestions: (data.results || []).map((r: any) => r.query).filter(Boolean).slice(0, 6) });
  } catch {
    return res.json({ suggestions: [] });
  }
});

app.get('/api/search', requireUser, async (req, res) => {
  const q = String(req.query.q || '').trim();
  if (!q) return res.status(400).json({ error: 'Укажи поисковый запрос.' });
  const key = process.env.BRAVE_SEARCH_API_KEY;
  if (!key) return res.status(503).json({ error: 'Поиск не настроен: добавь BRAVE_SEARCH_API_KEY на сервере.' });
  try {
    const url = new URL('https://api.search.brave.com/res/v1/web/search');
    url.searchParams.set('q', q);
    url.searchParams.set('count', '10');
    const response = await fetch(url, { headers: { 'X-Subscription-Token': key, 'Accept': 'application/json' } });
    if (!response.ok) return res.status(502).json({ error: 'Внешний поисковый сервис временно недоступен.' });
    const data = await response.json() as any;
    const results = (data.web?.results || []).map((r: any) => ({ title: r.title, url: r.url, description: r.description }));
    return res.json({ results });
  } catch {
    return res.status(502).json({ error: 'Не удалось выполнить поиск.' });
  }
});

app.listen(port, () => console.log(`Bilet API listening on ${port}`));
