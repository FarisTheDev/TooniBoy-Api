/**
 * Vercel serverless entry point.
 * Vercel passes a Node IncomingMessage / ServerResponse pair to this default
 * export, so the exact same handler used by `npm start` serves every route
 * (/home, /search, /series, /episode, /embed, /stream, /player, ...).
 *
 * vercel.json rewrites all incoming paths to this function.
 */
import { handleRequest } from '../src/server.js';

export default async function handler(req, res) {
  return handleRequest(req, res);
}
