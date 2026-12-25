// お問い合わせフォームの送信（POST /api/contact）
// Cloudflare Email Service の send_email バインディング（EMAIL）で contact@wozzy.jp に届ける。
// 返信先（Reply-To）は入力されたメールアドレスにするので、届いたメールにそのまま返信できる。

export const CONTACT_PATH = '/api/contact';

const KINDS = ['サービスについて', '施設の掲載・協業について', '取材について', 'そのほか'];
const EMAIL_RE = /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[^\s@<>()",;:]+$/;
const LIMITS = { name: 100, mail: 254, org: 100, body: 5000 };

const json = (status, data) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
  });

/** "名前 <addr@example.com>" または "addr@example.com" を Email Service の from に直す */
function parseFrom(raw) {
  const s = String(raw || '').trim();
  const m = /^(.*?)\s*<([^<>]+)>$/.exec(s);
  const email = (m ? m[2] : s).trim();
  if (!EMAIL_RE.test(email)) return null;
  const name = m ? m[1].trim().replace(/^"|"$/g, '') : '';
  return name ? { email, name } : email;
}

/** 改行などの制御文字を除く（件名や1行の項目に使う） */
const oneLine = (v) => String(v ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').trim();
/** 本文は改行だけ残して、ほかの制御文字を除く */
const multiLine = (v) => String(v ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]+/g, '').trim();

/** 別のサイトからの送信を断る（Origin が無いときは Referer で見る） */
function sameOrigin(request) {
  const host = new URL(request.url).host;
  const src = request.headers.get('Origin') || request.headers.get('Referer');
  if (!src) return false;
  try {
    return new URL(src).host === host;
  } catch {
    return false;
  }
}

/** 全角の数字・記号を半角にし、空白をまとめる（電話番号用） */
function normalizeTel(v) {
  return oneLine(v)
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[－ー―‐]/g, '-')
    .replace(/＋/g, '+')
    .replace(/（/g, '(')
    .replace(/）/g, ')')
    .replace(/\s+/g, ' ');
}
const TEL_RE = /^\+?[0-9()\- ]+$/;
const telDigits = (v) => v.replace(/\D/g, '').length;

/** 入力を確かめて、送る内容を返す。だめなときは { error } */
export function validate(f) {
  const kind = oneLine(f.kind);
  const name = oneLine(f.name);
  const mail = oneLine(f.mail);
  const tel = normalizeTel(f.tel);
  const org = oneLine(f.org);
  const body = multiLine(f.body);
  if (!KINDS.includes(kind)) return { error: 'ご用件を選んでください。' };
  if (!name) return { error: 'お名前を入力してください。' };
  if (name.length > LIMITS.name) return { error: `お名前は${LIMITS.name}文字以内で入力してください。` };
  if (!mail || mail.length > LIMITS.mail || !EMAIL_RE.test(mail)) return { error: 'メールアドレスを正しく入力してください。' };
  if (!tel) return { error: '電話番号を入力してください。' };
  if (!TEL_RE.test(tel) || telDigits(tel) < 10 || telDigits(tel) > 15) return { error: '電話番号を正しく入力してください。' };
  if (org.length > LIMITS.org) return { error: `会社名/組織名は${LIMITS.org}文字以内で入力してください。` };
  if (!body) return { error: 'お問い合わせ内容を入力してください。' };
  if (body.length > LIMITS.body) return { error: `お問い合わせ内容は${LIMITS.body}文字以内で入力してください。` };
  return { kind, name, mail, tel, org, body };
}

export function buildMessage({ kind, name, mail, tel, org, body }, { now = new Date(), ip = '' } = {}) {
  const at = new Intl.DateTimeFormat('ja-JP', {
    timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  }).format(now);
  const subject = `【お問い合わせ】${kind}｜${name} 様`;
  const text = [
    'wozzy.jp のお問い合わせフォームから送信がありました。',
    'このメールに返信すると、送信した方に届きます。',
    '',
    `ご用件：${kind}`,
    `お名前：${name}`,
    `メールアドレス：${mail}`,
    `電話番号：${tel}`,
    `会社名/組織名：${org || '（未入力）'}`,
    `送信日時：${at}`,
    ...(ip ? [`送信元IP：${ip}`] : []),
    '',
    '――― 内容 ―――',
    body,
  ].join('\n');
  return { subject, text };
}

async function verifyTurnstile(env, token, ip) {
  if (!env.TURNSTILE_SECRET_KEY) return true;
  const form = new URLSearchParams({ secret: env.TURNSTILE_SECRET_KEY, response: String(token || '') });
  if (ip) form.append('remoteip', ip);
  try {
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: form });
    const d = await r.json();
    return d.success === true;
  } catch {
    return false;
  }
}

export async function handleContact(request, env) {
  if (request.method !== 'POST') return json(405, { ok: false, error: 'POST だけを受け付けます。' });
  if (!sameOrigin(request)) return json(403, { ok: false, error: '送信できませんでした。ページを開き直してください。' });

  let f;
  try {
    const type = request.headers.get('Content-Type') || '';
    if (type.includes('application/json')) f = await request.json();
    else f = Object.fromEntries(await request.formData());
  } catch {
    return json(400, { ok: false, error: '送信内容を読み取れませんでした。' });
  }
  if (!f || typeof f !== 'object') return json(400, { ok: false, error: '送信内容を読み取れませんでした。' });

  // ボット対策：人には見えない項目に何か入っていたら、送ったふりをして捨てる
  if (oneLine(f.website)) return json(200, { ok: true });

  const v = validate(f);
  if (v.error) return json(400, { ok: false, error: v.error });

  const ip = request.headers.get('CF-Connecting-IP') || '';
  if (!(await verifyTurnstile(env, f['cf-turnstile-response'], ip))) {
    return json(400, { ok: false, error: 'ロボットでないことの確認ができませんでした。もう一度お試しください。' });
  }

  const from = parseFrom(env.CONTACT_FROM);
  const to = oneLine(env.CONTACT_TO);
  if (!env.EMAIL || !from || !EMAIL_RE.test(to)) {
    console.error('contact: not configured');
    return json(503, { ok: false, error: '現在フォームから送信できません。' });
  }

  try {
    await env.EMAIL.send({ to, from, replyTo: v.mail, ...buildMessage(v, { ip }) });
  } catch (e) {
    console.error('contact: send failed', { code: e?.code, error: String(e?.message || e).slice(0, 200) });
    return json(502, { ok: false, error: '送信に失敗しました。時間をおいてもう一度お試しください。' });
  }
  return json(200, { ok: true });
}
