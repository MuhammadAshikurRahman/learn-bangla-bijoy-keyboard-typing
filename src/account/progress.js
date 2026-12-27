// প্রগ্রেস রাখা ও মেলানো। লগইন ছাড়া: আগের সেই একই localStorage কী। লগইন করা: প্রতি অ্যাকাউন্টের আলাদা কী।
const SAVE_KEY = 'bijoy_game_v1'
export const DEFAULT_SAVE = { xp: 0, stages: {}, unlockAll: false, sound: true, resetAt: 0 }
const keyFor = uid => (uid ? SAVE_KEY + ':' + uid : SAVE_KEY)

export const readRaw = uid => { try { return JSON.parse(localStorage.getItem(keyFor(uid)) || 'null') } catch { return null } }
export const readSave = uid => ({ ...DEFAULT_SAVE, ...(readRaw(uid) || {}) })
export const writeSave = (uid, s) => { try { localStorage.setItem(keyFor(uid), JSON.stringify(s)) } catch { /* ignore */ } }
export const removeSave = uid => { try { localStorage.removeItem(keyFor(uid)) } catch { /* ignore */ } }

const max = (a, b) => Math.max(a || 0, b || 0)

// local = এই ডিভাইসের, other = ক্লাউড বা অতিথি অবস্থার। প্রতিটি লেভেলে সেরাটা থাকে।
// XP যোগ না করে বড়টা নেওয়া হয়, নইলে প্রতিবার সিঙ্কে দ্বিগুণ হতো।
export function mergeSaves(local, other) {
  if (!other) return local
  const a = { ...DEFAULT_SAVE, ...local }, b = { ...DEFAULT_SAVE, ...other }
  // "প্রগ্রেস মুছুন" করলে নতুন প্রজন্ম শুরু হয়; পুরোনো ডিভাইসের আগের ডেটা আর ফিরে আসে না
  if (a.resetAt > b.resetAt) return a
  if (b.resetAt > a.resetAt) return { ...b, sound: a.sound, unlockAll: a.unlockAll }
  const stages = {}
  for (const id of new Set([...Object.keys(a.stages), ...Object.keys(b.stages)])) {
    const x = a.stages[id] || {}, y = b.stages[id] || {}
    stages[id] = { stars: max(x.stars, y.stars), best: max(x.best, y.best), plays: max(x.plays, y.plays) }
  }
  return { ...a, xp: max(a.xp, b.xp), stages }
}
