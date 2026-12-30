import test from 'node:test';
import assert from 'node:assert/strict';
import { handleContact, validate, buildMessage } from '../src/contact.js';

const ORIGIN = 'https://wozzy.jp';
const good = { kind: 'サービスについて', name: '山田 太郎', mail: 'taro@example.com', tel: '03-1234-5678', org: '', body: 'こんにちは。\n質問があります。', website: '' };

function env(over = {}) {
  const sent = [];
  return {
    sent,
    EMAIL: { send: async (m) => { sent.push(m); return { messageId: 'x' }; } },
    CONTACT_TO: 'contact@wozzy.jp',
    CONTACT_FROM: 'Wozzy お問い合わせフォーム <noreply@spolynks.com>',
    ...over,
  };
}
const req = (data, { origin = ORIGIN, method = 'POST', type = 'application/json' } = {}) =>
  new Request(`${ORIGIN}/api/contact`, {
    method,
    headers: { 'Content-Type': type, ...(origin ? { Origin: origin } : {}), 'CF-Connecting-IP': '203.0.113.5' },
    body: method === 'POST' ? (type === 'application/json' ? JSON.stringify(data) : new URLSearchParams(data)) : undefined,
  });

test('正しい入力なら contact@wozzy.jp に送り、返信先は入力したアドレス', async () => {
  const e = env();
  const r = await handleContact(req(good), e);
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { ok: true });
  assert.equal(e.sent.length, 1);
  const m = e.sent[0];
  assert.equal(m.to, 'contact@wozzy.jp');
  assert.deepEqual(m.from, { email: 'noreply@spolynks.com', name: 'Wozzy お問い合わせフォーム' });
  assert.equal(m.replyTo, 'taro@example.com');
  assert.equal(m.subject, '【お問い合わせ】サービスについて｜山田 太郎 様');
  assert.match(m.text, /お名前：山田 太郎/);
  assert.match(m.text, /メールアドレス：taro@example\.com/);
  assert.match(m.text, /電話番号：03-1234-5678/);
  assert.match(m.text, /会社名\/組織名：（未入力）/);
  assert.match(m.text, /送信元IP：203\.0\.113\.5/);
  assert.match(m.text, /こんにちは。\n質問があります。/);
});

test('フォーム形式（urlencoded）でも受け付ける', async () => {
  const e = env();
  const r = await handleContact(req(good, { type: 'application/x-www-form-urlencoded' }), e);
  assert.equal(r.status, 200);
  assert.equal(e.sent.length, 1);
});

test('別のサイトからの送信と、Origin の無い送信は断る', async () => {
  const e = env();
  assert.equal((await handleContact(req(good, { origin: 'https://evil.example' }), e)).status, 403);
  assert.equal((await handleContact(req(good, { origin: null }), e)).status, 403);
  assert.equal(e.sent.length, 0);
});

test('POST 以外は 405', async () => {
  assert.equal((await handleContact(req(null, { method: 'GET' }), env())).status, 405);
});

test('隠し項目に入力があれば、成功を返すが送らない', async () => {
  const e = env();
  const r = await handleContact(req({ ...good, website: 'http://spam.example' }), e);
  assert.equal(r.status, 200);
  assert.equal(e.sent.length, 0);
});

test('入力の不備は 400 と理由を返し、送らない', async () => {
  const cases = [
    [{ kind: 'ほかの用件' }, 'ご用件'],
    [{ name: '' }, 'お名前を入力'],
    [{ name: 'あ'.repeat(101) }, '100文字'],
    [{ mail: 'not-an-email' }, 'メールアドレス'],
    [{ mail: 'a@b.com\nBcc: x@y.com' }, 'メールアドレス'],
    [{ tel: '' }, '電話番号を入力'],
    [{ tel: '123' }, '電話番号を正しく'],
    [{ tel: '03-1234-abcd' }, '電話番号を正しく'],
    [{ tel: '1'.repeat(16) }, '電話番号を正しく'],
    [{ org: 'あ'.repeat(101) }, '会社名'],
    [{ body: '   ' }, '内容を入力'],
    [{ body: 'あ'.repeat(5001) }, '5000文字'],
  ];
  for (const [over, msg] of cases) {
    const e = env();
    const r = await handleContact(req({ ...good, ...over }), e);
    assert.equal(r.status, 400, JSON.stringify(over));
    assert.match((await r.json()).error, new RegExp(msg));
    assert.equal(e.sent.length, 0);
  }
});

test('件名・名前の改行は取り除く（ヘッダーに入らない）', () => {
  const v = validate({ ...good, name: '山田\r\nBcc: x@y.com' });
  assert.equal(v.name, '山田 Bcc: x@y.com');
  assert.doesNotMatch(buildMessage(v).subject, /[\r\n]/);
});

test('設定が足りないときは 503、送信に失敗したら 502', async () => {
  assert.equal((await handleContact(req(good), env({ EMAIL: undefined }))).status, 503);
  assert.equal((await handleContact(req(good), env({ CONTACT_FROM: 'bad' }))).status, 503);
  const failing = env({ EMAIL: { send: async () => { const err = new Error('nope'); err.code = 'E_RECIPIENT_NOT_ALLOWED'; throw err; } } });
  const orig = console.error; console.error = () => {};
  try {
    assert.equal((await handleContact(req(good), failing)).status, 502);
  } finally { console.error = orig; }
});

test('TURNSTILE_SECRET_KEY があるときは確認に通らないと送らない', async () => {
  const origFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ success: false }));
  try {
    const e = env({ TURNSTILE_SECRET_KEY: 'secret' });
    const r = await handleContact(req(good), e);
    assert.equal(r.status, 400);
    assert.equal(e.sent.length, 0);
  } finally { globalThis.fetch = origFetch; }
});

test('電話番号の全角は半角に直し、会社名があれば本文に入れる', async () => {
  const e = env();
  const r = await handleContact(req({ ...good, tel: '＋８１ ９０－１２３４－５６７８', org: '株式会社サンプル' }), e);
  assert.equal(r.status, 200);
  assert.match(e.sent[0].text, /電話番号：\+81 90-1234-5678/);
  assert.match(e.sent[0].text, /会社名\/組織名：株式会社サンプル/);
});

test('英語版（lang: en）はエラーを英語で返し、メールに英語版からと書く', async () => {
  const e = env();
  const bad = await handleContact(req({ ...good, lang: 'en', tel: '' }), e);
  assert.equal(bad.status, 400);
  assert.equal((await bad.json()).error, 'Please enter your phone number.');
  const ok = await handleContact(req({ ...good, lang: 'en' }), e);
  assert.equal(ok.status, 200);
  assert.equal(e.sent[0].subject, '【お問い合わせ・英語】サービスについて｜山田 太郎 様');
  assert.match(e.sent[0].text, /言語：英語/);
  assert.match(e.sent[0].text, /英語での返信をおすすめします/);
});

test('英語版のページからの、読む前のエラーも英語', async () => {
  const r = new Request(`${ORIGIN}/api/contact`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example', Referer: `${ORIGIN}/en/` }, body: '{}' });
  assert.match((await (await handleContact(r, env())).json()).error, /could not be sent/);
});
