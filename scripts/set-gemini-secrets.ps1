# Sends the Gemini key pool from .env.local to the Supabase project's secrets.
# Reads ONLY GEMINI_API_KEYS (comma separated) and GEMINI_API_KEY (single), never prints the keys,
# and never touches any other variable.
# Usage (from D:\Pawfolio AI):  powershell -ExecutionPolicy Bypass -File scripts\set-gemini-secrets.ps1

$ErrorActionPreference = "Stop"
$envFile = Join-Path $PSScriptRoot "..\.env.local"
if (-not (Test-Path $envFile)) { throw ".env.local not found at $envFile" }

function Read-Keys([string]$name) {
  $line = Get-Content $envFile | Where-Object { $_ -match "^\s*$name\s*=" } | Select-Object -First 1
  if (-not $line) { return @() }
  $value = ($line -replace "^\s*$name\s*=\s*", '').Trim().Trim('"').Trim("'")
  return @($value -split '[,\s;]+' | Where-Object { $_ })
}

$pool = @(Read-Keys "GEMINI_API_KEYS")
$single = @(Read-Keys "GEMINI_API_KEY")
$keys = @($pool + $single | Select-Object -Unique)

if ($keys.Count -eq 0) {
  throw "No Gemini keys found in .env.local. Add a line like: GEMINI_API_KEYS=AIza...,AIza...,AIza... (save the file first)."
}
if ($pool.Count -eq 0) {
  Write-Warning "No GEMINI_API_KEYS= line found, so only the single GEMINI_API_KEY will be used. Add a GEMINI_API_KEYS= line to use several keys."
}

$odd = @($keys | Where-Object { $_ -notmatch '^AIza[0-9A-Za-z_\-]{30,}$' })
if ($odd.Count -gt 0) {
  Write-Warning "$($odd.Count) of $($keys.Count) value(s) do not look like a Google AI key (they should start with AIza). Check for typos or quotes."
}

Write-Host "Found $($keys.Count) distinct key(s). Setting the Supabase secret GEMINI_API_KEYS (values are not shown)..."
npx supabase secrets set "GEMINI_API_KEYS=$($keys -join ',')"
if ($LASTEXITCODE -ne 0) { throw "supabase secrets set failed (exit $LASTEXITCODE). Run 'npx supabase login' and 'npx supabase link --project-ref ezmwrsgvdsppdoxttntp', then retry." }

Write-Host "Done. New function calls use the pool immediately; no redeploy is needed for a secret change."
