import { createClient } from '@supabase/supabase-js';
export const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8787';
const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
export const supabase = url && key ? createClient(url, key) : null;
