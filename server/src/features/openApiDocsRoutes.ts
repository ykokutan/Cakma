import type { Express, Request, Response } from 'express';

function escapeHtml(text: string): string {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildOpenApiSpec(opts?: { version?: string; serverUrl?: string }) {
  const version = opts?.version || '4.0.2';
  const serverUrl = opts?.serverUrl || '/';
  return {
    openapi: '3.1.0',
    info: {
      title: 'Çakma Realtime Platform & Bot API',
      version,
      summary: 'Ses, görüntülü arama, ödeme hub, VIP roller, telemetri, bot etkileşimleri ve yönetim uç noktaları',
    },
    servers: [{ url: serverUrl }],
    components: {
      securitySchemes: {
        bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
        botToken: { type: 'apiKey', in: 'header', name: 'Authorization' },
        stepUpToken: { type: 'apiKey', in: 'header', name: 'X-Step-Up-Token' },
      },
    },
    paths: {
      '/api/health': {
        get: { summary: 'Sistem sağlık durumu ve depolama motoru bilgisi', responses: { '200': { description: 'OK' } } },
      },
      '/api/openapi.json': {
        get: { summary: 'OpenAPI 3.1.0 spesifikasyonu', responses: { '200': { description: 'OpenAPI JSON' } } },
      },
      '/api/docs': {
        get: { summary: 'Etkileşimsiz CSP-uyumlu HTML API dokümantasyonu', responses: { '200': { description: 'HTML' } } },
      },
      '/api/rtc/ice-servers': {
        get: { summary: 'Geçici HMAC-SHA1 TURN/STUN ICE sunucu listesi', security: [{ bearerAuth: [] }], responses: { '200': { description: 'ICE list' } } },
      },
      '/api/telemetry/voice-mos': {
        post: { summary: 'ITU-T E-Model ses MOS kalite örneği kaydet', security: [{ bearerAuth: [] }], responses: { '200': { description: 'MOS recorded' } } },
      },
      '/api/telemetry/voice-mos/summary': {
        get: { summary: 'Yönetici için özet ses MOS ve zaman serisi', security: [{ bearerAuth: [] }], responses: { '200': { description: 'Summary' } } },
      },
      '/api/e2ee/vault': {
        get: { summary: 'Kullanıcı sıfır-bilgi E2EE anahtar kasasını getir', security: [{ bearerAuth: [] }], responses: { '200': { description: 'Vault' } } },
        put: { summary: 'Kullanıcı sıfır-bilgi E2EE anahtar kasasını kaydet', security: [{ bearerAuth: [] }], responses: { '200': { description: 'Saved' } } },
      },
      '/api/payments/coupons/validate': {
        post: { summary: 'Ödeme kupon kodunu doğrula', security: [{ bearerAuth: [] }], responses: { '200': { description: 'Coupon result' } } },
      },
      '/api/admin/payments/orders/{orderId}/refund': {
        post: { summary: 'Sipariş iadesi ve cüzdan bakiye geri alımı', security: [{ bearerAuth: [], stepUpToken: [] }], responses: { '200': { description: 'Refunded' } } },
      },
      '/api/servers/{serverId}/vip-offers': {
        get: { summary: 'Sunucudaki ücretli VIP rol paketlerini listele', security: [{ bearerAuth: [] }], responses: { '200': { description: 'VIP offers' } } },
        post: { summary: 'Sunucuya yeni VIP rol teklifi ekle', security: [{ bearerAuth: [] }], responses: { '200': { description: 'Created' } } },
      },
      '/api/servers/{serverId}/vip-offers/{offerId}/purchase': {
        post: { summary: 'Cüzdan bakiyesiyle VIP rol satın al', security: [{ bearerAuth: [] }], responses: { '200': { description: 'Purchased' } } },
      },
      '/api/creator/summary': {
        get: { summary: 'Sunucu sahibi hak ediş bakiyesi ve satış özeti', security: [{ bearerAuth: [] }], responses: { '200': { description: 'Summary' } } },
      },
      '/api/creator/payouts': {
        post: { summary: 'Creator hak ediş çekim talebi oluştur', security: [{ bearerAuth: [] }], responses: { '200': { description: 'Requested' } } },
      },
      '/api/bot/v1/channels/{channelId}/messages': {
        post: { summary: 'Bot API üzerinden kanala etkileşimli butonlu mesaj gönder', security: [{ botToken: [] }], responses: { '200': { description: 'Sent' } } },
      },
      '/api/bots/interactions/click': {
        post: { summary: 'Mesaj içi bot etkileşim butonunu tetikle', security: [{ bearerAuth: [] }], responses: { '200': { description: 'Acknowledged' } } },
      },
      '/api/admin/step-up/verify': {
        post: { summary: 'Yüksek riskli admin işlemleri için Step-Up token al', security: [{ bearerAuth: [] }], responses: { '200': { description: 'Step-Up Token' } } },
      },
      '/api/admin/webhooks/dlq': {
        get: { summary: 'Başarısız webhook ölü mektup kuyruğunu (DLQ) listele', security: [{ bearerAuth: [] }], responses: { '200': { description: 'DLQ list' } } },
      },
      '/api/admin/audit/siem': {
        get: { summary: 'Denetim kayıtlarını JSONL (SIEM) veya JSON biçiminde dışa aktar', security: [{ bearerAuth: [] }], responses: { '200': { description: 'SIEM stream' } } },
      },
    },
  };
}

export function buildOpenApiDocsHtml(spec: ReturnType<typeof buildOpenApiSpec>): string {
  const rows = Object.entries(spec.paths)
    .flatMap(([routePath, methods]) =>
      Object.entries(methods as Record<string, { summary?: string }>).map(([method, meta]) => ({
        method: method.toUpperCase(),
        path: routePath,
        summary: meta?.summary || '',
      }))
    )
    .map(
      (item) => `
      <div class="card">
        <div class="row">
          <span class="method m-${item.method.toLowerCase()}">${escapeHtml(item.method)}</span>
          <code>${escapeHtml(item.path)}</code>
        </div>
        <p>${escapeHtml(item.summary)}</p>
      </div>`
    )
    .join('\n');

  return `<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(spec.info.title)} — v${escapeHtml(spec.info.version)}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #090b10; color: #f8fafc; margin: 0; padding: 32px 20px; }
    .wrap { max-width: 920px; margin: 0 auto; }
    header { margin-bottom: 24px; border-bottom: 1px solid rgba(255,255,255,0.1); padding-bottom: 16px; }
    h1 { margin: 0 0 6px; font-size: 22px; }
    .meta { color: #94a3b8; font-size: 13px; }
    .pill { display: inline-block; padding: 3px 10px; border-radius: 999px; background: rgba(56,189,248,0.15); color: #7dd3fc; font-size: 12px; font-weight: 700; margin-right: 8px; }
    .card { background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.09); border-radius: 14px; padding: 14px 16px; margin-bottom: 10px; }
    .row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
    code { font-family: ui-monospace, monospace; font-size: 13px; color: #e2e8f0; }
    p { margin: 6px 0 0; font-size: 13px; color: #94a3b8; }
    .method { font-size: 11px; font-weight: 800; padding: 3px 8px; border-radius: 7px; letter-spacing: 0.04em; }
    .m-get { background: rgba(16,185,129,0.2); color: #6ee7b7; }
    .m-post { background: rgba(59,130,246,0.22); color: #93c5fd; }
    .m-put { background: rgba(245,158,11,0.22); color: #fcd34d; }
    .m-patch { background: rgba(168,85,247,0.22); color: #d8b4fe; }
    .m-delete { background: rgba(244,63,94,0.22); color: #fda4af; }
    a { color: #38bdf8; text-decoration: none; }
  </style>
</head>
<body>
  <div class="wrap">
    <header>
      <div><span class="pill">OpenAPI ${escapeHtml(spec.openapi)}</span><span class="pill">v${escapeHtml(spec.info.version)}</span></div>
      <h1>${escapeHtml(spec.info.title)}</h1>
      <div class="meta">${escapeHtml(spec.info.summary)} · Ham şema: <a href="/api/openapi.json">/api/openapi.json</a></div>
    </header>
    ${rows}
  </div>
</body>
</html>`;
}

export function registerOpenApiDocsRoutes(
  app: Express,
  opts?: { getVersion?: () => string }
): void {
  app.get('/api/openapi.json', (req: Request, res: Response) => {
    const proto = req.headers['x-forwarded-proto'] || req.protocol || 'http';
    const host = req.headers.host || '127.0.0.1:4000';
    return res.json(
      buildOpenApiSpec({
        version: opts?.getVersion?.() || '4.0.2',
        serverUrl: `${proto}://${host}`,
      })
    );
  });

  app.get('/api/docs', (req: Request, res: Response) => {
    const proto = req.headers['x-forwarded-proto'] || req.protocol || 'http';
    const host = req.headers.host || '127.0.0.1:4000';
    const spec = buildOpenApiSpec({
      version: opts?.getVersion?.() || '4.0.2',
      serverUrl: `${proto}://${host}`,
    });
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.send(buildOpenApiDocsHtml(spec));
  });
}
