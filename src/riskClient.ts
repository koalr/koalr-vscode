import * as https from 'https';
import * as http from 'http';
import * as url from 'url';

export interface PullRequest {
  id: string;
  number: number;
  title: string;
  branch: string;
}

export interface RiskResult {
  riskScore: number;
  riskLabel: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  topFactors: string[];
}

function request<T>(apiUrl: string, path: string, apiKey: string): Promise<T | null> {
  return new Promise((resolve) => {
    const parsed = new url.URL(apiUrl);
    const isHttps = parsed.protocol === 'https:';
    const transport = isHttps ? https : http;
    const port = parsed.port || (isHttps ? '443' : '80');

    const options: http.RequestOptions = {
      hostname: parsed.hostname,
      port: parseInt(port, 10),
      path,
      method: 'GET',
      headers: {
        'X-API-Key': apiKey,
        Accept: 'application/json',
      },
    };

    const req = transport.request(options, (res) => {
      if (res.statusCode === 404 || res.statusCode === 401 || res.statusCode === 403) {
        resolve(null);
        res.resume();
        return;
      }

      const chunks: Buffer[] = [];
      res.on('data', (chunk: Buffer) => chunks.push(chunk));
      res.on('end', () => {
        try {
          const body = Buffer.concat(chunks).toString('utf8');
          resolve(JSON.parse(body) as T);
        } catch {
          resolve(null);
        }
      });
    });

    req.on('error', () => resolve(null));
    req.setTimeout(10_000, () => {
      req.destroy();
      resolve(null);
    });
    req.end();
  });
}

export async function findOpenPr(
  apiUrl: string,
  apiKey: string,
  branch: string,
): Promise<PullRequest | null> {
  const path = `/api/v1/pull-requests?branch=${encodeURIComponent(branch)}&limit=1`;
  const result = await request<{ data: PullRequest[] } | PullRequest[]>(apiUrl, path, apiKey);
  if (!result) return null;

  // Handle both wrapped { data: [...] } and bare array responses
  const items = Array.isArray(result) ? result : ((result as { data: PullRequest[] }).data ?? []);

  return items[0] ?? null;
}

export async function fetchRisk(
  apiUrl: string,
  apiKey: string,
  prId: string,
): Promise<RiskResult | null> {
  const path = `/api/v1/pull-requests/${encodeURIComponent(prId)}/risk`;
  return request<RiskResult>(apiUrl, path, apiKey);
}
