@echo off
REM Pawfolio local backup scribe engine (VoxSOAP ml-serving: Whisper ASR + Qwen GGUF draft).
REM   Health:  http://127.0.0.1:8321/health
REM   The Pawfolio app (npm run dev, http://localhost:5173) calls it from the Scribe review page
REM   only when the main AI (Gemini) fails. Keep this window open while you want the backup available.
REM   To allow the deployed app as well, set VOXSOAP_ALLOWED_ORIGINS below (comma separated).
set HF_HUB_DISABLE_SYMLINKS_WARNING=1
set VOXSOAP_DEVICE=cpu
set VOXSOAP_SOAP_BACKEND=auto
set VOXSOAP_SOAP_GGUF_FILE=qwen2.5-1.5b-instruct-q4_k_m.gguf
set VOXSOAP_DRAFT_MAX_NEW_TOKENS=512
set VOXSOAP_ALLOWED_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
start "pawfolio-backup-scribe (8321)" /min "D:\Pawfolio AI\.venv-ml64\Scripts\python.exe" -m uvicorn app:app --app-dir "D:\Pawfolio AI\ml-serving" --host 127.0.0.1 --port 8321
echo Started the local backup scribe on http://127.0.0.1:8321 (minimized window).
echo First use loads the models and takes about a minute.
