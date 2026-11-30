# One command for the whole backend: applies new database migrations, then deploys every Edge Function.
# Usage (from D:\Pawfolio AI):   npm run deploy:backend
$ErrorActionPreference = "Stop"
Set-Location (Join-Path $PSScriptRoot "..")

function Step($label, [scriptblock]$cmd) {
  Write-Host "`n== $label" -ForegroundColor Cyan
  & $cmd
  if ($LASTEXITCODE -ne 0) { throw "$label failed (exit $LASTEXITCODE). Fix the error above and run again." }
}

Step "Pending migrations" { npx supabase migration list --remote }
Step "Applying migrations" { npx supabase db push --remote --yes }
Step "Deploying functions" { npx supabase functions deploy capture ask previsit-summary scribe-process --yes }
Step "Deploying the calendar feed" { npx supabase functions deploy calendar --no-verify-jwt --yes }

Write-Host "`nBackend is up to date." -ForegroundColor Green
