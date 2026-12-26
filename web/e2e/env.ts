import {existsSync} from "node:fs";
import path from "node:path";

// 작업 폴더 여러 곳에서 동시에 돌리면 포트가 부딪힌다. E2E_API_PORT / E2E_WEB_PORT 로 바꾼다.
export const API_PORT = Number(process.env.E2E_API_PORT ?? 8100)
export const WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 3100)
export const API_HOST = `http://localhost:${API_PORT}`
export const API_DIR = path.resolve(__dirname, "../../api")

const localPython = path.join(API_DIR, "venv/bin/python")
export const PYTHON = process.env.E2E_PYTHON ?? (existsSync(localPython) ? localPython : "python")

// 서버 환경변수 PUSH_API_TOKEN (n8n이 /push/send 를 부를 때 쓰는 값)
export const PUSH_API_TOKEN = "e2e-push-token"
