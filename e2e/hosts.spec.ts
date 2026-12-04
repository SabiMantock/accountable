// Both running servers answer only requests addressed to this computer, so a web page
// using DNS rebinding reaches neither the app, nor the API through Vite's proxy, nor
// the API directly. backend/tests/test_security.py covers every API route; this checks
// the servers as npm run dev runs them.
import { request as httpRequest } from "node:http";
import { API_PORT, WEB_PORT } from "../playwright.config";
import { expect, test } from "./fixtures";

function status(port: number, path: string, host: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const req = httpRequest({ host: "127.0.0.1", port, path, headers: { host } }, (res) => {
      res.resume();
      resolve(res.statusCode ?? 0);
    });
    req.on("error", reject);
    req.end();
  });
}

// What each path answers a request from this computer with no sign-in: the app's pages and
// the open routes answer, and the rest of the API asks for a sign-in (AUTH-4).
const ANSWERS: Record<string, number> = {
  "/": 200,
  "/pipeline": 200,
  "/api/health": 200,
  "/api/config": 200,
  "/api/contacts": 401,
  "/api/dashboard": 401,
};

test("the frontend's server refuses a foreign Host, for the app and for the API behind it", async () => {
  for (const path of ["/", "/pipeline", "/api/health", "/api/contacts"]) {
    expect(await status(WEB_PORT, path, `127.0.0.1:${WEB_PORT}`), path).toBe(ANSWERS[path]);
    expect(await status(WEB_PORT, path, "localhost"), path).toBe(ANSWERS[path]);
    expect(await status(WEB_PORT, path, "attacker.example"), path).toBe(403);
  }
});

test("the backend refuses a foreign Host", async () => {
  for (const path of ["/api/health", "/api/config", "/api/contacts", "/api/dashboard"]) {
    expect(await status(API_PORT, path, `127.0.0.1:${API_PORT}`), path).toBe(ANSWERS[path]);
    expect(await status(API_PORT, path, `attacker.example:${API_PORT}`), path).toBe(400);
  }
});
