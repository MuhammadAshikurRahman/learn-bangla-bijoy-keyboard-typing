import React, { useEffect, useState } from 'react'
import { supabase, siteUrl } from '../account/supabase.js'
import './site.css'

const SYNC_TEXT = { saving: '☁️ সিঙ্ক হচ্ছে…', saved: '✅ ক্লাউডে সংরক্ষিত', error: '⚠️ সিঙ্ক হয়নি, আবার চেষ্টা হবে', off: '' }

export function TopNav({ current, account }) {
  const { user, profile } = account
  const name = profile?.name || user?.email?.split('@')[0]
  const avatar = user?.user_metadata?.avatar_url || user?.user_metadata?.picture || ''
  const link = (hash, label) => <a href={hash} className={current === hash ? 'on' : ''}>{label}</a>
  return <nav className="nav">
    <a href="#" className="nav-brand">⌨️ বাংলা টাইপিং অভিযান</a>
    <div className="nav-links">
      {link('#', 'হোম')}
      {link('#map', 'অনুশীলন')}
      {user
        ? <a href="#profile" className={current === '#profile' ? 'on' : ''}>{avatar ? <img className="nav-avatar" src={avatar} alt="" referrerPolicy="no-referrer" /> : '👤 '}<span className="nav-name">{name}</span></a>
        : link('#login', 'লগইন')}
    </div>
  </nav>
}

export const Page = ({ current, account, narrow, children }) =>
  <div className="pg-root"><div className={'pg-inner' + (narrow ? ' narrow' : '')}>
    <TopNav current={current} account={account} />
    {children}
  </div></div>

export function HomePage({ account, curriculum, stageCount }) {
  const features = [
    ['🖐️', 'আঙুল দেখিয়ে শেখা', 'পর্দার কীবোর্ডে কোন কী কোন আঙুল দিয়ে চাপতে হবে, তা প্রতিটি ধাপে দেখানো হয়।'],
    ['🎨', 'অক্ষরে অক্ষরে রং', 'যা ঠিক টাইপ হয়েছে তা সবুজ হয়। যুক্তবর্ণ ও কার কোন ক্রমে লিখতে হয়, চোখের সামনেই বোঝা যায়।'],
    ['🎯', 'নির্ভুলতা ও গতি', 'প্রতিটি লেভেলে নির্ভুলতা ও WPM দেখা যায়। ভালো করলে স্টার, XP আর নতুন র‍্যাঙ্ক।'],
    ['🧠', 'স্মৃতি ও চূড়ান্ত পরীক্ষা', 'শব্দ দেখে মনে রেখে টাইপ করা, আর শেষে কোনো ইঙ্গিত ছাড়া পরীক্ষা।'],
  ]
  const faq = [
    ['লগইন করা কি বাধ্যতামূলক?', 'না। লগইন ছাড়াই সব অনুশীলন করা যায়। তখন প্রগ্রেস শুধু এই ব্রাউজারে থাকে।'],
    ['লগইন করলে কী লাভ?', 'প্রগ্রেস ক্লাউডে থাকে, তাই অন্য ফোন বা কম্পিউটার থেকেও আগের জায়গা থেকে শুরু করা যায়। লগইনের আগে করা অনুশীলনও অ্যাকাউন্টে যোগ হয়।'],
    ['কোন কীবোর্ড লাগবে?', 'ইংরেজি (QWERTY) লেখা সাধারণ কীবোর্ডই যথেষ্ট। বিজয় সফটওয়্যার চালু করতে হবে না, অ্যাপ নিজেই বিজয় লেআউট অনুযায়ী লেখে।'],
    ['মোবাইলে চলবে?', 'পড়া ও প্রগ্রেস দেখা যায়। টাইপিং অনুশীলনের জন্য ফিজিক্যাল কীবোর্ড লাগবে।'],
  ]
  return <Page current="#" account={account}>
    <header className="hero">
      <h1>বিজয় কীবোর্ডে বাংলা টাইপিং শিখুন</h1>
      <p>একদম প্রথম কী থেকে পুরো বাক্য পর্যন্ত, ধাপে ধাপে। খেলার মতো করে, বিনা খরচে, কিছু ইনস্টল না করেই।</p>
      <div className="hero-cta">
        <a className="btn big" href="#map">▶ অনুশীলন শুরু করুন</a>
        {!account.user && <a className="btn big ghost" href="#login">লগইন করে প্রগ্রেস রাখুন</a>}
      </div>
    </header>

    <section className="grid">
      {features.map(([e, t, d]) => <article className="card" key={t}><div className="ico">{e}</div><h3>{t}</h3><p>{d}</p></article>)}
    </section>

    <section>
      <h2>কীভাবে ব্যবহার করবেন</h2>
      <ol className="steps">
        <li><b>শুরু করুন।</b> "অনুশীলন" পেজে গিয়ে প্রথম লেভেল খুলুন। তর্জনী রাখুন F ও J কী-তে।</li>
        <li><b>নির্দেশনা মেনে চাপুন।</b> পর্দায় যে কী ও আঙুল দেখাবে, সেটিই চাপুন।</li>
        <li><b>পরের লেভেল খুলুন।</b> একটি লেভেল শেষ করলে পরেরটি খোলে। কিছু লেভেলে ৯৫% নির্ভুলতা লাগে।</li>
        <li><b>নিয়মিত ফিরে আসুন।</b> প্রতিদিন অল্প সময় অনুশীলন করুন, পুরোনো লেভেলে ফিরে স্টার বাড়ান।</li>
      </ol>
    </section>

    <section>
      <h2>পাঠ্যক্রম — {curriculum.length.toLocaleString('bn-BD')}টি ধাপ, {stageCount}টি লেভেল</h2>
      <div className="list">
        {curriculum.map(s => <article className="card row" key={s.id} style={{ borderLeftColor: s.color }}>
          <div className="ico">{s.emoji}</div>
          <div><h3>{s.title}</h3><p>{s.blurb}</p></div>
        </article>)}
      </div>
    </section>

    <section>
      <h2>সাধারণ প্রশ্ন</h2>
      {faq.map(([q, a]) => <details className="card" key={q}><summary>{q}</summary><p>{a}</p></details>)}
    </section>
    <footer className="foot">বাংলা টাইপিং অভিযান · <a href="#privacy">প্রাইভেসি পলিসি</a> · <a href="#terms">শর্তাবলি</a></footer>
  </Page>
}

const Msg = ({ m }) => m ? <p className={'msg ' + (m.ok ? 'ok' : 'bad')} role="status">{m.t}</p> : null

const friendly = error => {
  const t = error?.message || ''
  if (/invalid login/i.test(t)) return 'ইমেইল বা পাসওয়ার্ড ঠিক নেই।'
  if (/already registered/i.test(t)) return 'এই ইমেইলে আগে থেকেই অ্যাকাউন্ট আছে। সাইন ইন করুন।'
  if (/not confirmed/i.test(t)) return 'আগে ইমেইলে পাঠানো লিংকে ক্লিক করে অ্যাকাউন্ট নিশ্চিত করুন।'
  if (/fetch|network/i.test(t)) return 'ইন্টারনেট সংযোগ পাওয়া যাচ্ছে না।'
  return 'সমস্যা হয়েছে: ' + t
}

// ফর্ম জমা দেওয়ার সাধারণ অংশ: চলাকালে বাটন বন্ধ, ফলাফল বার্তা
function useSubmit() {
  const [busy, setBusy] = useState(false), [msg, setMsg] = useState(null)
  const run = fn => async e => {
    e?.preventDefault()
    setBusy(true); setMsg(null)
    try { const ok = await fn(); if (ok) setMsg({ ok: true, t: ok }) }
    catch (err) { setMsg({ ok: false, t: friendly(err) }) }
    setBusy(false)
  }
  return { busy, msg, run }
}
const check = ({ error }) => { if (error) throw error }

export function LoginPage({ account, authError }) {
  const [mode, setMode] = useState('in')            // in | up | forgot
  const [name, setName] = useState(''), [email, setEmail] = useState(''), [pass, setPass] = useState('')
  const { busy, msg, run } = useSubmit()

  const google = run(async () => {
    sessionStorage.setItem('after_login', '#map')
    check(await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: siteUrl() } }))
  })
  const submit = run(async () => {
    if (mode === 'forgot') {
      check(await supabase.auth.resetPasswordForEmail(email, { redirectTo: siteUrl() }))
      return 'পাসওয়ার্ড বদলানোর লিংক ইমেইলে পাঠানো হয়েছে। লিংকটি এই ব্রাউজারেই খুলুন।'
    }
    sessionStorage.setItem('after_login', '#map')
    if (mode === 'up') {
      const res = await supabase.auth.signUp({ email, password: pass, options: { data: { name }, emailRedirectTo: siteUrl() } })
      check(res)
      return res.data.session ? 'অ্যাকাউন্ট তৈরি হয়েছে।' : 'ইমেইলে পাঠানো লিংকে ক্লিক করে অ্যাকাউন্ট নিশ্চিত করুন।'
    }
    check(await supabase.auth.signInWithPassword({ email, password: pass }))
  })

  return <Page current="#login" account={account} narrow>
    <div className="card form">
      <h2>{mode === 'up' ? 'নতুন অ্যাকাউন্ট' : mode === 'forgot' ? 'পাসওয়ার্ড ভুলে গেছেন?' : 'সাইন ইন'}</h2>
      {!supabase ? <p>লগইন সুবিধা এখনো চালু করা হয়নি। লগইন ছাড়াই <a href="#map">অনুশীলন করতে পারেন</a>।</p> : <>
        {authError && <Msg m={{ ok: false, t: 'লগইন সম্পন্ন হয়নি: ' + authError }} />}
        {mode !== 'forgot' && <><button type="button" className="btn google" onClick={google} disabled={busy}><b>G</b> Google দিয়ে সাইন ইন</button><div className="or">অথবা</div></>}
        <form onSubmit={submit}>
          {mode === 'up' && <label>নাম<input value={name} onChange={e => setName(e.target.value)} required maxLength={80} autoComplete="name" /></label>}
          <label>ইমেইল<input type="email" value={email} onChange={e => setEmail(e.target.value)} required autoComplete="email" /></label>
          {mode !== 'forgot' && <label>পাসওয়ার্ড<input type="password" value={pass} onChange={e => setPass(e.target.value)} required minLength={mode === 'up' ? 8 : undefined} autoComplete={mode === 'up' ? 'new-password' : 'current-password'} /></label>}
          <button className="btn" disabled={busy}>{busy ? 'অপেক্ষা করুন…' : mode === 'up' ? 'অ্যাকাউন্ট তৈরি করুন' : mode === 'forgot' ? 'লিংক পাঠান' : 'সাইন ইন'}</button>
        </form>
        <Msg m={msg} />
        <div className="alt">
          {mode !== 'in' && <button type="button" className="link" onClick={() => setMode('in')}>সাইন ইন করুন</button>}
          {mode !== 'up' && <button type="button" className="link" onClick={() => setMode('up')}>নতুন অ্যাকাউন্ট খুলুন</button>}
          {mode === 'in' && <button type="button" className="link" onClick={() => setMode('forgot')}>পাসওয়ার্ড ভুলে গেছেন?</button>}
        </div>
        <p className="note">লগইন ঐচ্ছিক। <a href="#map">লগইন ছাড়াই চালিয়ে যান</a></p>
      </>}
    </div>
  </Page>
}

function AccountTab({ account }) {
  const { user, profile, saveProfile, recovery, setRecovery } = account
  const hasPassword = (user.identities || []).some(i => i.provider === 'email') || !!user.user_metadata?.has_password
  const [name, setName] = useState(''), [mobile, setMobile] = useState(''), [email, setEmail] = useState(user.email || '')
  const [old, setOld] = useState(''), [pass, setPass] = useState(''), [again, setAgain] = useState('')
  useEffect(() => { setName(profile?.name || ''); setMobile(profile?.mobile || '') }, [profile])
  const info = useSubmit(), mail = useSubmit(), pw = useSubmit()

  const saveInfo = info.run(async () => {
    const m = mobile.replace(/[\s-]/g, '')
    if (m && !/^(\+?88)?01[3-9]\d{8}$/.test(m) && !/^\+\d{8,15}$/.test(m)) throw new Error('মোবাইল নম্বরটি ঠিক নেই (যেমন 01712345678)')
    const error = await saveProfile({ name: name.trim(), mobile: m })
    if (error) throw error
    return 'তথ্য সংরক্ষিত হয়েছে।'
  })
  const saveEmail = mail.run(async () => {
    if (email === user.email) throw new Error('এটিই আপনার বর্তমান ইমেইল')
    check(await supabase.auth.updateUser({ email }, { emailRedirectTo: siteUrl() }))
    return 'নিশ্চিত করার লিংক ইমেইলে পাঠানো হয়েছে। লিংকে ক্লিক করার পর ইমেইল বদলাবে।'
  })
  const needOld = hasPassword && !recovery
  const savePass = pw.run(async () => {
    if (pass !== again) throw new Error('দুটি পাসওয়ার্ড মেলেনি')
    if (needOld) check(await supabase.auth.signInWithPassword({ email: user.email, password: old }))
    check(await supabase.auth.updateUser({ password: pass, data: { has_password: true } }))
    setOld(''); setPass(''); setAgain(''); setRecovery(false)
    return 'পাসওয়ার্ড সংরক্ষিত হয়েছে।'
  })

  return <>
    <form className="card form" onSubmit={saveInfo}>
      <h3>ব্যক্তিগত তথ্য</h3>
      <label>নাম<input value={name} onChange={e => setName(e.target.value)} required maxLength={80} autoComplete="name" /></label>
      <label>মোবাইল<input type="tel" value={mobile} onChange={e => setMobile(e.target.value)} placeholder="01XXXXXXXXX" maxLength={20} autoComplete="tel" /></label>
      <button className="btn" disabled={info.busy || !profile}>সংরক্ষণ করুন</button>
      <Msg m={info.msg} />
    </form>
    <form className="card form" onSubmit={saveEmail}>
      <h3>ইমেইল</h3>
      <label>ইমেইল ঠিকানা<input type="email" value={email} onChange={e => setEmail(e.target.value)} required /></label>
      <button className="btn" disabled={mail.busy}>ইমেইল বদলান</button>
      <Msg m={mail.msg} />
    </form>
    <form className="card form" onSubmit={savePass}>
      <h3>{hasPassword ? 'পাসওয়ার্ড বদলান' : 'পাসওয়ার্ড সেট করুন'}</h3>
      {!hasPassword && <p className="note">আপনি Google দিয়ে সাইন ইন করেন। পাসওয়ার্ড সেট করলে ইমেইল দিয়েও ঢুকতে পারবেন।</p>}
      {needOld && <label>বর্তমান পাসওয়ার্ড<input type="password" value={old} onChange={e => setOld(e.target.value)} required autoComplete="current-password" /></label>}
      <label>নতুন পাসওয়ার্ড (অন্তত ৮ অক্ষর)<input type="password" value={pass} onChange={e => setPass(e.target.value)} required minLength={8} autoComplete="new-password" /></label>
      <label>আবার লিখুন<input type="password" value={again} onChange={e => setAgain(e.target.value)} required minLength={8} autoComplete="new-password" /></label>
      <button className="btn" disabled={pw.busy}>পাসওয়ার্ড সংরক্ষণ</button>
      <Msg m={pw.msg} />
    </form>
  </>
}

function PlanTab({ plan }) {
  const plans = [
    { id: 'free', title: 'ফ্রি', price: '৳০', items: ['সব বর্তমান লেভেল', 'প্রগ্রেস ক্লাউডে সংরক্ষণ', 'একাধিক ডিভাইসে ব্যবহার'] },
    { id: 'premium', title: 'প্রিমিয়াম', price: 'শিগগিরই', items: ['ফ্রি প্ল্যানের সবকিছু', 'অতিরিক্ত অনুশীলন (পরিকল্পনায় আছে)'] },
  ]
  return <div className="grid two">
    {plans.map(p => <article key={p.id} className={'card plan' + (plan === p.id ? ' current' : '')}>
      <h3>{p.title}</h3><div className="price">{p.price}</div>
      <ul>{p.items.map(i => <li key={i}>{i}</li>)}</ul>
      {plan === p.id ? <span className="badge">আপনার বর্তমান প্ল্যান</span> : p.id === 'premium' && <span className="badge off">এখনো চালু হয়নি</span>}
    </article>)}
  </div>
}

export function ProfilePage({ account, stats }) {
  const { user, profile, sync, signOut, recovery } = account
  const [tab, setTab] = useState('account')
  const [leaving, setLeaving] = useState(false)
  const logout = async () => {
    setLeaving(true)
    try { await signOut(); window.location.hash = '' } finally { setLeaving(false) }
  }
  return <Page current="#profile" account={account} narrow>
    <header className="card me">
      <div className="avatar">{stats.rank.e}</div>
      <div>
        <h2>{profile?.name || user.email}</h2>
        <p>{stats.rank.t} · {stats.xp} XP · ⭐ {stats.stars} · ✅ {stats.cleared} লেভেল</p>
        <p className="note">{SYNC_TEXT[sync]}</p>
      </div>
    </header>
    {recovery && <Msg m={{ ok: true, t: 'নিচে নতুন পাসওয়ার্ড দিন।' }} />}
    <div className="tabs" role="tablist">
      <button role="tab" aria-selected={tab === 'account'} className={tab === 'account' ? 'on' : ''} onClick={() => setTab('account')}>অ্যাকাউন্ট</button>
      <button role="tab" aria-selected={tab === 'plan'} className={tab === 'plan' ? 'on' : ''} onClick={() => setTab('plan')}>প্ল্যান</button>
      <button className="logout" onClick={logout} disabled={leaving}>{leaving ? 'বের হচ্ছে…' : 'লগআউট'}</button>
    </div>
    {tab === 'account' ? <AccountTab account={account} /> : <PlanTab plan={profile?.plan || 'free'} />}
  </Page>
}

export const CONTACT_EMAIL = 'mdashikurrahman50000@gmail.com'
const LEGAL_UPDATED = '২৭ ডিসেম্বর ২০২৬'

const LegalLinks = () => <p className="legal-links"><a href="#privacy">প্রাইভেসি পলিসি</a> · <a href="#terms">শর্তাবলি</a></p>

export function PrivacyPage({ account }) {
  return <Page current="#privacy" account={account} narrow>
    <section className="pg-head">
      <h1>প্রাইভেসি পলিসি</h1>
      <p className="muted">সর্বশেষ আপডেট: {LEGAL_UPDATED}</p>
    </section>
    <section className="card legal">
      <h2>১. আমরা কোন তথ্য সংগ্রহ করি</h2>
      <ul>
        <li><b>অ্যাকাউন্টের তথ্য (ঐচ্ছিক):</b> আপনি ইমেইল/পাসওয়ার্ড বা Google দিয়ে লগইন করলে আপনার নাম ও ইমেইল ঠিকানা নেওয়া হয়। প্রোফাইলে নিজের ইচ্ছামতো মোবাইল নম্বর দিলে সেটিও সংরক্ষণ করা হয়।</li>
        <li><b>অনুশীলনের অগ্রগতি:</b> তারকা, পয়েন্ট (XP), সেরা গতি, কতবার খেলেছেন এবং কোন ধাপ শেষ করেছেন, এই তথ্যগুলো। এগুলো শুধু আপনার অভিজ্ঞতা ও প্রগ্রেস দেখানোর জন্য ব্যবহৃত হয়।</li>
        <li><b>লগইন ছাড়া ব্যবহার:</b> লগইন না করে খেললে অগ্রগতি শুধু আপনার ব্রাউজারের localStorage-এ থাকে। আমাদের সার্ভারে কিছু পাঠানো হয় না।</li>
      </ul>
      <h2>২. তথ্য কীভাবে ব্যবহার করি</h2>
      <p>অ্যাকাউন্ট চালু রাখতে, লগইন নিরাপদ রাখতে, আপনার অগ্রগতি একাধিক ডিভাইসে সিঙ্ক করতে এবং আপনার সাথে যোগাযোগ করতে (যেমন পাসওয়ার্ড রিসেট) এই তথ্য ব্যবহার করা হয়। আমরা আপনার তথ্য বিজ্ঞাপনদাতা বা কোনো তৃতীয় পক্ষের কাছে বিক্রি করি না।</p>
      <h2>৩. তথ্য কোথায় রাখা হয়</h2>
      <p>অ্যাকাউন্টের তথ্য ও ক্লাউড-সিঙ্ক করা অগ্রগতি <b>Supabase</b>-এর নিরাপদ ডেটাবেসে রাখা হয়। প্রতিটি ব্যবহারকারী শুধু নিজের তথ্য দেখতে ও বদলাতে পারেন। লগইন প্রক্রিয়ার জন্য <b>Google</b>-এর সাইন-ইন সেবা ব্যবহার করা হয়। এই সেবাগুলো তাদের নিজস্ব গোপনীয়তা নীতির আওতাধীন।</p>
      <h2>৪. আপনার অধিকার</h2>
      <ul>
        <li>প্রোফাইল পেজ থেকে নাম, মোবাইল ও ইমেইল বদলাতে পারবেন, এবং পাসওয়ার্ড পরিবর্তন করতে পারবেন।</li>
        <li>অগ্রগতি রিসেট করতে পারবেন।</li>
        <li>অ্যাকাউন্ট ও সব তথ্য মুছে ফেলার অনুরোধ করতে চাইলে নিচের ইমেইলে লিখুন।</li>
      </ul>
      <h2>৫. কুকি ও বিজ্ঞাপন</h2>
      <p>এই অ্যাপ লগইন সেশন ধরে রাখতে ব্রাউজারের স্টোরেজ ব্যবহার করে। কোনো বিজ্ঞাপন বা ট্র্যাকিং কুকি ব্যবহার করা হয় না।</p>
      <h2>৬. শিশুদের তথ্য</h2>
      <p>এই সেবা কোনো শিশুর কাছ থেকে জেনেশুনে তথ্য সংগ্রহ করে না। ১৩ বছরের নিচের কেউ অ্যাকাউন্ট খুললে অভিভাবক আমাদের জানালে আমরা সেই তথ্য মুছে দেব।</p>
      <h2>৭. নীতিতে পরিবর্তন</h2>
      <p>এই নীতি বদলালে এই পেজেই আপডেট করা হবে এবং উপরের তারিখ বদলানো হবে।</p>
      <h2>৮. যোগাযোগ</h2>
      <p>প্রশ্ন বা অনুরোধ থাকলে লিখুন: <a href={'mailto:' + CONTACT_EMAIL}>{CONTACT_EMAIL}</a></p>
      <LegalLinks />
    </section>
  </Page>
}

export function TermsPage({ account }) {
  return <Page current="#terms" account={account} narrow>
    <section className="pg-head">
      <h1>ব্যবহারের শর্তাবলি</h1>
      <p className="muted">সর্বশেষ আপডেট: {LEGAL_UPDATED}</p>
    </section>
    <section className="card legal">
      <h2>১. সেবার বর্ণনা</h2>
      <p>বাংলা টাইপিং অভিযান বিজয় কীবোর্ডে বাংলা টাইপিং শেখার একটি ওয়েব অ্যাপ। এটি বিনামূল্যে ব্যবহার করা যায়। লগইন ঐচ্ছিক, এবং লগইন ছাড়াও অনুশীলন করা যায়।</p>
      <h2>২. অ্যাকাউন্ট</h2>
      <ul>
        <li>আপনাকে সঠিক তথ্য দিতে হবে এবং আপনার পাসওয়ার্ড গোপন রাখতে হবে।</li>
        <li>আপনার অ্যাকাউন্ট দিয়ে অন্য কেউ যাতে ব্যবহার না করে, তার দায়িত্ব আপনার।</li>
      </ul>
      <h2>৩. গ্রহণযোগ্য ব্যবহার</h2>
      <p>অ্যাপের কোনো ক্ষতি করা, অন্যের অ্যাকাউন্টে অননুমোদিতভাবে প্রবেশ করা, বা সার্ভিসের নিরাপত্তায় বাধা দেওয়া নিষিদ্ধ।</p>
      <h2>৪. বুদ্ধিবৃত্তিক সম্পত্তি</h2>
      <p>অ্যাপের ডিজাইন, লেখা ও কোড সংশ্লিষ্ট মালিকের। অনুমতি ছাড়া সেগুলো পুনরুৎপাদন বা বাণিজ্যিকভাবে ব্যবহার করা যাবে না।</p>
      <h2>৫. সেবার পরিবর্তন ও বন্ধ</h2>
      <p>সেবার কিছু অংশ বদলানো, সীমিত করা বা বন্ধ করার অধিকার আমরা রাখি। বড় পরিবর্তন হলে আগে থেকে জানানোর চেষ্টা করা হবে।</p>
      <h2>৬. দায়মুক্তি</h2>
      <p>সেবাটি "যেমন আছে" অবস্থায় দেওয়া হয়। আইনে যতটুকু অনুমতি আছে, অ্যাপ ব্যবহারের ফলে সরাসরি কোনো ক্ষতির দায় কর্তৃপক্ষ নেবে না।</p>
      <h2>৭. শর্ত বদলানো</h2>
      <p>এই শর্ত বদলাতে পারে। পরিবর্তনের পর অ্যাপ ব্যবহার চালিয়ে গেলে নতুন শর্ত মেনে নেওয়া হয়েছে বলে ধরা হবে।</p>
      <h2>৮. যোগাযোগ</h2>
      <p>প্রশ্ন থাকলে লিখুন: <a href={'mailto:' + CONTACT_EMAIL}>{CONTACT_EMAIL}</a></p>
      <LegalLinks />
    </section>
  </Page>
}