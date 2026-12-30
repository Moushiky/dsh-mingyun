/**
 * Host half of the 命·运 bundle.
 *
 * The Client (browser) is bound by the DSH page CSP `connect-src 'self'`, so it
 * cannot fetch the local oMLX server directly. This host route runs in the DSH
 * Node process (no CSP) and proxies chat-completion requests to oMLX on the
 * DSH origin, which the Client may call as same-origin.
 *
 * Route: POST /api/mingyun/llm   body: { messages, model?, max_tokens? }
 */

export const inject = ['webServer'];

const OMLX_BASE = (typeof process !== 'undefined' && process.env && process.env.MINGYUN_OMLX_BASE) || 'http://127.0.0.1:1234/v1';
const DEFAULT_MODEL = (typeof process !== 'undefined' && process.env && process.env.MINGYUN_MODEL) || 'Qwen4-35B-A3B-oQ4e-mtp';

function sendJson(res, status, obj) {
  try {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify(obj));
  } catch (_) { /* already ended */ }
}

export function apply(ctx, config) {
  const web = ctx.webServer || (typeof ctx.get === 'function' ? ctx.get('webServer') : undefined);
  if (!web || typeof web.register !== 'function') return;
  const register = () => web.register({
    kind: 'exact',
    path: '/api/mingyun/llm',
    auth: 'anonymous',
    handler: async (req, res) => {
      try {
        let body = '';
        for await (const chunk of req) body += chunk;
        let parsed = {};
        try { parsed = JSON.parse(body || '{}'); } catch (_) { return sendJson(res, 400, { error: { message: '请求体不是合法 JSON' } }); }
        const messages = parsed.messages;
        if (!Array.isArray(messages) || !messages.length) return sendJson(res, 400, { error: { message: 'messages 必须是非空数组' } });
        const model = parsed.model || DEFAULT_MODEL;
        const maxTokens = Number(parsed.max_tokens) > 0 ? Number(parsed.max_tokens) : 3000;

        const upstream = await fetch(OMLX_BASE + '/chat/completions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          // 关闭思考：Qwen4 的思考会吃光整个 token 额度导致正文为空，关掉后直接作答、完整且快
          body: JSON.stringify({ model, messages, max_tokens: maxTokens, stream: false, chat_template_kwargs: { enable_thinking: false } }),
        });
        const text = await upstream.text();
        let data;
        try { data = JSON.parse(text); } catch (_) { data = { error: { message: 'oMLX 返回非 JSON：' + text.slice(0, 200) } }; }
        sendJson(res, upstream.status >= 400 ? upstream.status : 200, data);
      } catch (e) {
        sendJson(res, 502, { error: { message: '代理到 oMLX 失败：' + String((e && e.message) || e) + '（确认 oMLX 在 ' + OMLX_BASE + ' 运行）' } });
      }
    },
  });
  // 官方模式：用 ctx.effect 包裹注册并绑定清理；没有 ctx.effect 时直接注册
  if (typeof ctx.effect === 'function') ctx.effect(register, 'mingyun: POST /api/mingyun/llm');
  else register();
}