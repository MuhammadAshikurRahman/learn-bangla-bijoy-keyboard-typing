# লগইন চালু করার নিয়ম (একবার করলেই হবে)

কী না দিলে অ্যাপ আগের মতোই চলে, শুধু লগইন বন্ধ থাকে।

## ১. ফাইল বসানো
zip-এর ভেতরের ফাইলগুলো প্রোজেক্ট ফোল্ডারে একই জায়গায় বসান, তারপর:

    npm install

## ২. Supabase প্রজেক্ট
1. https://supabase.com -এ অ্যাকাউন্ট খুলে New project তৈরি করুন।
2. SQL Editor খুলে `supabase/schema.sql`-এর পুরোটা পেস্ট করে **Run** করুন।
3. Project Settings → API থেকে **Project URL** ও **anon public** কী নিন।
   `service_role` কী কখনো অ্যাপে বা GitHub-এ দেবেন না।

## ৩. কী বসানো
`.env.example` কপি করে `.env` নামে রাখুন ও দুটি মান বসান। `.env` GitHub-এ যাবে না।
Vercel-এ: Project → Settings → Environment Variables-এ একই দুটি নাম ও মান দিয়ে আবার Deploy করুন।

## ৪. ঠিকানার অনুমতি
Supabase → Authentication → URL Configuration:
- Site URL: আপনার সাইটের ঠিকানা (যেমন `https://your-app.vercel.app/`)
- Redirect URLs: ওই ঠিকানা এবং `http://localhost:5173/`

## ৫. Google সাইন-ইন
1. https://console.cloud.google.com → APIs & Services → OAuth consent screen পূরণ করুন।
2. Credentials → Create credentials → OAuth client ID → **Web application**।
3. Authorized redirect URI: `https://<আপনার-প্রজেক্ট>.supabase.co/auth/v1/callback`
4. Client ID ও Client secret নিয়ে Supabase → Authentication → Providers → Google-এ বসিয়ে চালু করুন।

## ৬. চালু করার আগে
- Supabase-এর নিজস্ব ইমেইল পাঠানো শুধু পরীক্ষার জন্য এবং খুব সীমিত। আসল ব্যবহারকারীর আগে Authentication → SMTP-তে নিজের ইমেইল সার্ভিস যোগ করুন।
- একটি গোপনীয়তা নীতি (Privacy Policy) পেজ রাখুন, কারণ নাম, ইমেইল ও মোবাইল জমা হচ্ছে।

## কাউকে premium করা
Table Editor → profiles → ওই ব্যবহারকারীর `plan` = `premium`।
ব্যবহারকারী নিজে এই ঘর বদলাতে পারে না। পরে পেমেন্ট যোগ করলে পেমেন্ট যাচাই করে সার্ভার থেকেই এটি বদলাতে হবে।
প্রিমিয়াম পাঠের কনটেন্ট `premium_lessons` টেবিলে রাখুন, JavaScript ফাইলে নয়।
