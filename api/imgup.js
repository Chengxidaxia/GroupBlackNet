// imgup.js — Vercel Function：图片上传转发 pixhost.to（/api/imgup）
import { toWebRequest, sendResponse } from './_lib.mjs';
import imgupHandler from '../lib/imgup.mjs';

export default async function handler(req, res) {
  try {
    const r = await imgupHandler(toWebRequest(req));
    await sendResponse(res, r);
  } catch (e) {
    const msg = String((e && e.message) || e);
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ msg, code: 1, error: msg, data: { errFiles: [], succMap: {} } }));
  }
}
