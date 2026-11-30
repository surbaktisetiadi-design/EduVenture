import { createClient } from '@supabase/supabase-js';

export const SUPABASE_URL = 'https://cnkdcmojmzglfstnuzuq.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_mAHHTbFtgG0y2GEojRCCgA_eEDgIcFj';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);