import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from './supabase.js'
import { mergeSaves, readRaw, readSave, removeSave, writeSave } from './progress.js'

async function pullProgress(uid) {
  const { data, error } = await supabase.from('progress').select('data').eq('user_id', uid).maybeSingle()
  if (error) throw error
  return data?.data || null
}
async function pushProgress(uid, save) {
  const { error } = await supabase.from('progress').upsert({ user_id: uid, data: save, updated_at: new Date().toISOString() })
  if (error) throw error
}

export function useAccount() {
  const [session, setSession] = useState(null)
  const [ready, setReady] = useState(!supabase)
  const [recovery, setRecovery] = useState(false)
  const [profile, setProfile] = useState(null)
  const [sync, setSync] = useState('off')              // off | saving | saved | error
  const [store, setStore] = useState(() => ({ uid: null, data: readSave(null) }))
  const ref = useRef(store), synced = useRef(''), chain = useRef(Promise.resolve())
  const uid = session?.user?.id || null

  const update = useCallback(next => { ref.current = next; setStore(next) }, [])
  const setSave = useCallback(fn => update({ uid: ref.current.uid, data: fn(ref.current.data) }), [update])

  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true) })
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === 'PASSWORD_RECOVERY') setRecovery(true)
      setSession(s); setReady(true)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  useEffect(() => { writeSave(store.uid, store.data) }, [store])

  // ক্লাউড থেকে আনা → মেলানো → ফেরত পাঠানো। একটার পর একটা চলে, যাতে দুটি সিঙ্ক একে অন্যকে না মোছে।
  const syncNow = useCallback(id => {
    const job = async () => {
      if (ref.current.uid !== id) return true
      setSync('saving')
      try {
        const remote = await pullProgress(id)
        if (ref.current.uid !== id) return true
        const guest = readRaw(null)
        let data = mergeSaves(ref.current.data, remote)
        if (guest) data = mergeSaves(data, { ...guest, resetAt: data.resetAt })   // অতিথি অবস্থার অগ্রগতি অ্যাকাউন্টে যোগ
        update({ uid: id, data })
        await pushProgress(id, data)
        synced.current = id + JSON.stringify(data)
        if (guest) removeSave(null)
        setSync('saved')
        return true
      } catch (e) {
        console.warn('sync failed', e)
        setSync('error')
        return false
      }
    }
    chain.current = chain.current.then(job)
    return chain.current
  }, [update])

  // অ্যাকাউন্ট বদলালে: সেই অ্যাকাউন্টের (বা অতিথির) ডেটা দেখাও
  useEffect(() => {
    if (!ready) return
    if (ref.current.uid !== uid) update({ uid, data: readSave(uid) })
    synced.current = ''
    setProfile(null)
    if (!uid) { setSync('off'); return }
    syncNow(uid)
    supabase.from('profiles').select('name, mobile, plan').eq('id', uid).maybeSingle()
      .then(({ data, error }) => { if (!error && ref.current.uid === uid) setProfile(data || { name: '', mobile: '', plan: 'free' }) })
  }, [ready, uid, syncNow, update])

  // প্রগ্রেস বদলালে একটু পরে সিঙ্ক
  useEffect(() => {
    if (!uid || store.uid !== uid || !synced.current) return
    if (synced.current === uid + JSON.stringify(store.data)) return
    const t = setTimeout(() => syncNow(uid), 1500)
    return () => clearTimeout(t)
  }, [store, uid, syncNow])

  // নেট ফিরলে বা ট্যাবে ফিরলে আবার মেলানো
  useEffect(() => {
    if (!uid) return
    const again = () => { if (document.visibilityState === 'visible') syncNow(uid) }
    window.addEventListener('online', again)
    document.addEventListener('visibilitychange', again)
    return () => { window.removeEventListener('online', again); document.removeEventListener('visibilitychange', again) }
  }, [uid, syncNow])

  const signOut = async () => {
    if (uid) await syncNow(uid)                        // ব্যর্থ হলেও এই অ্যাকাউন্টের কপি ডিভাইসে থাকে, পরের লগইনে সিঙ্ক হবে
    await supabase.auth.signOut({ scope: 'local' })
  }

  const saveProfile = async fields => {
    const { data, error } = await supabase.from('profiles').update(fields).eq('id', uid).select('name, mobile, plan').single()
    if (!error) setProfile(data)
    return error
  }

  return { save: store.data, setSave, ready, user: session?.user || null, profile, saveProfile, sync, signOut, recovery, setRecovery }
}
