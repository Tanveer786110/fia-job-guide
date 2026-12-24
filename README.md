# FIA Job Guide — PakExam Portal

Pakistan exam preparation website for FIA Sub-Inspector, ASI and Constable posts, with MCQs, AI-powered quiz analysis and downloadable past papers.

**Live website:** https://fia-job-guide.onrender.com/

## Pages

- `public/index.html` — home page
- `public/fia-si.html` — FIA Sub-Inspector preparation
- `public/fia-asi.html` — FIA Assistant Sub-Inspector preparation
- `public/fia-constable.html` — FIA Constable preparation
- `public/past-papers.html` — past papers download page

## Run locally

```bash
npm install
npm start
```

The AI analysis endpoint (`/api/analyze`) needs a `GROQ_API_KEY` environment variable. Never commit API keys to this repository.

## Deployment

The live site runs on Render from this repository. Pushing to the `main` branch updates the source; verify the live site after each deployment.
