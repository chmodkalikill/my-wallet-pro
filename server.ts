import 'dotenv/config';
import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';

const firebaseConfigPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
const firebaseConfig = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf-8')) as { projectId: string };

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

// ---------------------------------------------------------------------------
// Firebase ID Token Verifier (RSA-SHA256 using Google's public x509 certs)
// ---------------------------------------------------------------------------
let cachedCerts: Record<string, string> = {};
let certsExpiresAt = 0;

async function getFirebasePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (now < certsExpiresAt && Object.keys(cachedCerts).length > 0) {
    return cachedCerts;
  }
  const resp = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
  );
  if (!resp.ok) {
    throw new Error('Unable to fetch Firebase verification certificates');
  }
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/);
  const maxAgeMs = maxAgeMatch ? Number(maxAgeMatch[1]) * 1000 : 3600 * 1000;
  cachedCerts = (await resp.json()) as Record<string, string>;
  certsExpiresAt = now + maxAgeMs;
  return cachedCerts;
}

function base64UrlToBuffer(input: string): Buffer {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
  return Buffer.from(normalized + pad, 'base64');
}

interface VerifiedFirebaseToken {
  uid: string;
  email: string;
  emailVerified: boolean;
}

async function verifyFirebaseIdToken(idToken: string): Promise<VerifiedFirebaseToken> {
  const parts = idToken.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed token');
  }
  const [headerB64, payloadB64, sigB64] = parts;
  const header = JSON.parse(base64UrlToBuffer(headerB64).toString('utf-8')) as {
    alg?: string;
    kid?: string;
  };
  const payload = JSON.parse(base64UrlToBuffer(payloadB64).toString('utf-8')) as {
    iss?: string;
    aud?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    email?: string;
    email_verified?: boolean;
  };

  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Invalid token algorithm or key ID');
  }

  const certs = await getFirebasePublicCerts();
  const cert = certs[header.kid];
  if (!cert) {
    throw new Error('Unknown signing certificate');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const isValidSig = verifier.verify(cert, base64UrlToBuffer(sigB64));
  if (!isValidSig) {
    throw new Error('Invalid token signature');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const projectId = firebaseConfig.projectId;
  if (payload.aud !== projectId) {
    throw new Error('Invalid token audience');
  }
  if (payload.iss !== `https://securetoken.google.com/${projectId}`) {
    throw new Error('Invalid token issuer');
  }
  if (!payload.sub || typeof payload.sub !== 'string') {
    throw new Error('Missing token subject');
  }
  if (!payload.exp || payload.exp <= nowSec) {
    throw new Error('Token expired');
  }
  if (!payload.email || payload.email_verified !== true) {
    throw new Error('Verified email required');
  }

  return {
    uid: payload.sub,
    email: payload.email,
    emailVerified: true,
  };
}

// ---------------------------------------------------------------------------
// Express App & Middleware
// ---------------------------------------------------------------------------
async function createServer() {
  const app = express();
  app.use(express.json({ limit: '256kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/insights', async (req, res) => {
    try {
      const authHeader = req.headers.authorization || '';
      if (!authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'Authentication required' });
      }
      const token = authHeader.slice(7).trim();
      await verifyFirebaseIdToken(token);

      if (!process.env.GEMINI_API_KEY) {
        return res.status(503).json({
          error: 'AI Insights key is not configured in environment secrets.',
        });
      }

      const body = req.body as {
        language?: string;
        currency?: string;
        monthLabel?: string;
        totalBalance?: number;
        monthIncome?: number;
        monthExpense?: number;
        monthNet?: number;
        receivables?: number;
        payables?: number;
        topCategories?: Array<{ name: string; spent: number; budgetLimit?: number | null }>;
        goalsSummary?: Array<{ name: string; saved: number; target: number }>;
      };

      const lang = body.language === 'ar' ? 'ar' : 'en';
      const currency = String(body.currency || 'EGP').slice(0, 10);
      const monthLabel = String(body.monthLabel || 'Current Month').slice(0, 40);

      const safeSummary = {
        currency,
        monthLabel,
        totalBalance: Number(body.totalBalance) || 0,
        monthIncome: Number(body.monthIncome) || 0,
        monthExpense: Number(body.monthExpense) || 0,
        monthNet: Number(body.monthNet) || 0,
        receivables: Number(body.receivables) || 0,
        payables: Number(body.payables) || 0,
        topCategories: Array.isArray(body.topCategories)
          ? body.topCategories.slice(0, 10).map((c) => ({
              name: String(c.name || '').slice(0, 60),
              spent: Number(c.spent) || 0,
              budgetLimit: c.budgetLimit != null ? Number(c.budgetLimit) : null,
            }))
          : [],
        goalsSummary: Array.isArray(body.goalsSummary)
          ? body.goalsSummary.slice(0, 8).map((g) => ({
              name: String(g.name || '').slice(0, 80),
              saved: Number(g.saved) || 0,
              target: Number(g.target) || 0,
            }))
          : [],
      };

      const systemInstruction =
        lang === 'ar'
          ? 'أنت مستشار مالي شخصي دقيق وعملي. قم بتحليل الأرقام المالية المقدمة فقط باللغة العربية الواضحة، وقدم ملخصاً موجزاً وتنبيهات حقيقية ونصائح عملية قابلة للتنفيذ دون اختراع أرقام غير موجودة.'
          : 'You are a concise, practical personal finance advisor. Analyze only the provided financial numbers and deliver clear, actionable guidance without inventing figures.';

      const prompt =
        lang === 'ar'
          ? `حلل البيانات المالية التالية لشهر ${safeSummary.monthLabel} بعملة ${safeSummary.currency}:\n${JSON.stringify(safeSummary)}`
          : `Analyze this financial snapshot for ${safeSummary.monthLabel} in ${safeSummary.currency}:\n${JSON.stringify(safeSummary)}`;

      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: prompt,
        system_instruction: systemInstruction,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              headline: { type: 'string' },
              healthLabel: { type: 'string', enum: ['strong', 'balanced', 'caution'] },
              summary: { type: 'string' },
              insights: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    title: { type: 'string' },
                    detail: { type: 'string' },
                    priority: { type: 'string', enum: ['high', 'medium', 'low'] },
                  },
                  required: ['title', 'detail', 'priority'],
                },
              },
              savingsPlan: { type: 'string' },
            },
            required: ['headline', 'healthLabel', 'summary', 'insights', 'savingsPlan'],
          },
        },
      });

      const raw = interaction.output_text?.trim();
      if (!raw) {
        return res.status(502).json({ error: 'Empty response from AI insights service' });
      }
      const parsed = JSON.parse(raw);
      return res.json(parsed);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to generate insights';
      const status =
        message.includes('token') || message.includes('Token') || message.includes('signature')
          ? 401
          : 500;
      return res.status(status).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`MyWallet Pro running on port ${port}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
