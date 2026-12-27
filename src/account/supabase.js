import { createClient } from '@supabase/supabase-js'

// দুটি মান .env (বা Vercel-এর Environment Variables) থেকে আসে। না থাকলে অ্যাপ আগের মতোই লগইন ছাড়া চলবে।
const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY

// PKCE: লগইন শেষে ?code=... দিয়ে ফেরে, তাই আমাদের #map / #stage-.. ঠিকানার সাথে সংঘর্ষ হয় না
export const supabase = url && key ? createClient(url, key, { auth: { flowType: 'pkce' } }) : null
export const siteUrl = () => window.location.origin + window.location.pathname
