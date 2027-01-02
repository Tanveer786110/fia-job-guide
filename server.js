const express = require('express');
const path = require('path');
const app = express();

app.disable('x-powered-by');
app.set('trust proxy', 1);

// Basic security headers
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});

app.use(express.json({ limit: '32kb' }));
app.use(express.static(path.join(__dirname, 'public'), {
  maxAge: '1h',
  setHeaders(res, filePath) {
    if (filePath.endsWith('.html')) res.setHeader('Cache-Control', 'no-cache');
    else if (filePath.endsWith('.pdf')) res.setHeader('Cache-Control', 'public, max-age=604800');
  }
}));

// Health check: tells us the server is up and whether an AI key is configured
// (never exposes the key itself).
app.get('/healthz', (req, res) => {
  res.json({ ok: true, aiConfigured: Boolean(process.env.GROQ_API_KEY) });
});

// Sitemap route
app.get('/sitemap.xml', (req, res) => {
  res.header('Content-Type', 'application/xml');
  res.send(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>https://fia-job-guide.onrender.com/</loc>
    <priority>1.0</priority>
  </url>
  <url>
    <loc>https://fia-job-guide.onrender.com/fia-si.html</loc>
    <priority>0.8</priority>
  </url>
  <url>
    <loc>https://fia-job-guide.onrender.com/fia-asi.html</loc>
    <priority>0.8</priority>
  </url>
  <url>
    <loc>https://fia-job-guide.onrender.com/fia-constable.html</loc>
    <priority>0.8</priority>
  </url>
  <url>
    <loc>https://fia-job-guide.onrender.com/past-papers.html</loc>
    <priority>0.7</priority>
  </url>
  <url>
    <loc>https://fia-job-guide.onrender.com/fia-assistant.html</loc>
    <priority>0.8</priority>
  </url>
  <url>
    <loc>https://fia-job-guide.onrender.com/fia-udc.html</loc>
    <priority>0.8</priority>
  </url>
  <url>
    <loc>https://fia-job-guide.onrender.com/fia-ldc.html</loc>
    <priority>0.8</priority>
  </url>
  <url>
    <loc>https://fia-job-guide.onrender.com/about.html</loc>
    <priority>0.5</priority>
  </url>
  <url>
    <loc>https://fia-job-guide.onrender.com/privacy-policy.html</loc>
    <priority>0.5</priority>
  </url>
  <url>
    <loc>https://fia-job-guide.onrender.com/contact.html</loc>
    <priority>0.5</priority>
  </url>
  <url>
    <loc>https://fia-job-guide.onrender.com/disclaimer.html</loc>
    <priority>0.5</priority>
  </url>
  <url>
    <loc>https://fia-job-guide.onrender.com/practice-paper-si.pdf</loc>
    <priority>0.5</priority>
  </url>
  <url>
    <loc>https://fia-job-guide.onrender.com/practice-paper-asi.pdf</loc>
    <priority>0.5</priority>
  </url>
  <url>
    <loc>https://fia-job-guide.onrender.com/practice-paper-constable.pdf</loc>
    <priority>0.5</priority>
  </url>
  <url>
    <loc>https://fia-job-guide.onrender.com/practice-paper-assistant.pdf</loc>
    <priority>0.5</priority>
  </url>
  <url>
    <loc>https://fia-job-guide.onrender.com/practice-paper-udc.pdf</loc>
    <priority>0.5</priority>
  </url>
  <url>
    <loc>https://fia-job-guide.onrender.com/practice-paper-ldc.pdf</loc>
    <priority>0.5</priority>
  </url>
  <url>
    <loc>https://fia-job-guide.onrender.com/fia-act-mcqs.html</loc>
    <priority>0.7</priority>
  </url>
  <url>
    <loc>https://fia-job-guide.onrender.com/pakistan-affairs-mcqs.html</loc>
    <priority>0.7</priority>
  </url>
  <url>
    <loc>https://fia-job-guide.onrender.com/english-mcqs.html</loc>
    <priority>0.7</priority>
  </url>
  <url><loc>https://fia-job-guide.onrender.com/general-knowledge-mcqs.html</loc></url>
  <url><loc>https://fia-job-guide.onrender.com/everyday-science-mcqs.html</loc></url>
  <url><loc>https://fia-job-guide.onrender.com/mathematics-mcqs.html</loc></url>
  <url><loc>https://fia-job-guide.onrender.com/islamiyat-mcqs.html</loc></url>
  <url><loc>https://fia-job-guide.onrender.com/current-affairs-mcqs.html</loc></url>
  <url><loc>https://fia-job-guide.onrender.com/current-affairs-december-2026.html</loc></url>
  <url><loc>https://fia-job-guide.onrender.com/current-affairs-january-2027.html</loc></url>
  <url><loc>https://fia-job-guide.onrender.com/topics.html</loc><priority>0.9</priority></url>
  <url><loc>https://fia-job-guide.onrender.com/fia-interview.html</loc><priority>0.7</priority></url>
</urlset>`);
});

// Simple in-memory rate limit for the AI endpoint: 30 requests/hour/IP.
const analyzeHits = new Map();
function rateLimited(ip) {
  const now = Date.now();
  const windowMs = 60 * 60 * 1000;
  const hits = (analyzeHits.get(ip) || []).filter(t => now - t < windowMs);
  hits.push(now);
  analyzeHits.set(ip, hits);
  return hits.length > 30;
}

function clean(value, maxLen) {
  return String(value == null ? '' : value).slice(0, maxLen);
}

// Local analysis used when the AI service is unavailable (missing/expired key,
// quota finished, or network error) so the quiz always gives useful feedback.
function fallbackAnalysis(topicLabel, score, total, accuracy, wrongQuestions) {
  let summary;
  if (accuracy >= 80) summary = 'Excellent performance — tum exam ke liye achi tarah tayyar ho.';
  else if (accuracy >= 65) summary = 'Good job — shortlisting level se upar ho, bas thodi aur practice chahiye.';
  else if (accuracy >= 50) summary = 'Theek ja rahe ho, lekin weak areas par kaam karna parega.';
  else summary = 'Abhi basics mazboot karne ki zaroorat hy — ghabrana nahi, plan se chalo.';

  const review = wrongQuestions.slice(0, 5)
    .map((q, i) => `${i + 1}. ${q.question} — Sahi jawab: ${q.correct}`)
    .join('\n');

  return [
    `📊 Summary: ${topicLabel} me tumhara score ${score}/${total} (${accuracy}%) raha. ${summary}`,
    wrongQuestions.length
      ? `⚠️ Weak: In sawalon ko dobara revise karo:\n${review}`
      : '⚠️ Weak: Koi ghalti nahi hui — is topic ko maintain rakho.',
    '💡 Tips: (1) Ghalat sawalon ke sahi jawab note karke kal dobara test do. (2) Roz 25 MCQs ka ek quiz lazmi karo, speed aur accuracy dono barhenge.',
    '🎯 Message: Consistency hi selection ki kunji hy — taiyari jari rakho!'
  ].join('\n');
}

// AI Analysis endpoint
app.post('/api/analyze', async (req, res) => {
  const body = req.body || {};
  const topic = clean(body.topic, 60);
  const topicLabel = clean(body.topicLabel || body.topic, 120);
  const score = Number(body.score);
  const total = Number(body.total);
  const wrongQuestions = (Array.isArray(body.wrongQuestions) ? body.wrongQuestions : [])
    .slice(0, 25)
    .map(q => ({
      question: clean(q && q.question, 300),
      chosen: clean(q && q.chosen, 200),
      correct: clean(q && q.correct, 200)
    }))
    .filter(q => q.question);

  if (!topic || !Number.isFinite(score) || !Number.isFinite(total) || total <= 0 || score < 0 || score > total) {
    return res.status(400).json({ error: 'Missing or invalid data' });
  }
  if (rateLimited(req.ip || 'unknown')) {
    return res.status(429).json({ error: 'Too many requests. Kuch dair baad dobara try karein.' });
  }

  const accuracy = Math.round((score / total) * 100);
  const local = () => res.json({
    analysis: fallbackAnalysis(topicLabel, score, total, accuracy, wrongQuestions),
    accuracy,
    source: 'local'
  });

  if (!process.env.GROQ_API_KEY) return local();

  const wrongSummary = wrongQuestions.slice(0, 8)
    .map((q, i) => `${i + 1}. Q: "${q.question}" — Chosen: "${q.chosen}" | Correct: "${q.correct}"`)
    .join('\n');
  const prompt = `FIA exam coach. Student quiz result:
Topic: ${topicLabel}, Score: ${score}/${total} (${accuracy}%)
Wrong: ${wrongSummary || 'None'}
Reply in Roman Urdu. Max 150 words. Format:
📊 Summary: [1 line]
⚠️ Weak: [topics]
💡 Tips: [2 tips]
🎯 Message: [motivation]`;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${process.env.GROQ_API_KEY}`
      },
      body: JSON.stringify({
        model: 'llama-3.1-8b-instant',
        messages: [{ role: 'user', content: prompt }],
        max_tokens: 300,
        temperature: 0.7
      })
    }).finally(() => clearTimeout(timer));

    if (!response.ok) {
      console.error('Groq error status:', response.status);
      return local();
    }
    const data = await response.json();
    const analysis = data && data.choices && data.choices[0] && data.choices[0].message
      ? data.choices[0].message.content
      : null;
    if (!analysis) return local();
    return res.json({ analysis, accuracy, source: 'ai' });
  } catch (err) {
    console.error('AI analysis failed, using local fallback:', err.message);
    return local();
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
