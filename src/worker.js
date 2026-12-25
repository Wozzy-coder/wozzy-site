// wozzy.jp の Worker。お問い合わせの送信（/api/contact）だけをここで受け、ほかは静的アセット（public/）を返す。
import { CONTACT_PATH, handleContact } from './contact.js';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === CONTACT_PATH) return handleContact(request, env);
    return env.ASSETS.fetch(request);
  },
};
