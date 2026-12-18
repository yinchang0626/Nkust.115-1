$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
$pythonExe = Join-Path $PSScriptRoot '.venv/Scripts/python.exe'
if (!(Test-Path -LiteralPath $pythonExe)) {
    $pythonExe = (Get-Command python -ErrorAction Stop).Source
}
$runtime = Join-Path $PSScriptRoot '.demo-runtime'
New-Item -ItemType Directory -Path $runtime -Force | Out-Null
$statePath = Join-Path $runtime 'processes.json'
if (Test-Path -LiteralPath $statePath) {
    throw 'Run stop-demo.ps1 before starting another demo.'
}
$tunnelExe = Join-Path $env:TEMP 'healthmonster-cloudflared.exe'
if (!(Test-Path -LiteralPath $tunnelExe)) {
    Invoke-WebRequest 'https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe' -OutFile $tunnelExe
}
$env:PORT = '5012'
if (Get-NetTCPConnection -State Listen -LocalPort 5012 -ErrorAction SilentlyContinue) {
    throw 'Port 5012 is already in use.'
}
$env:SECRET_KEY = [Guid]::NewGuid().ToString('N') + [Guid]::NewGuid().ToString('N')
$server = Start-Process $pythonExe -ArgumentList 'serve.py' -WorkingDirectory $PSScriptRoot -WindowStyle Hidden -RedirectStandardOutput (Join-Path $runtime 'server.log') -RedirectStandardError (Join-Path $runtime 'server-error.log') -PassThru
try {
    $ready = $false
    for ($i = 0; $i -lt 20; $i++) {
        Start-Sleep -Milliseconds 500
        try { $response = Invoke-WebRequest 'http://127.0.0.1:5012/' -UseBasicParsing; $ready = $response.StatusCode -eq 200 } catch {}
        if ($ready) { break }
    }
    if (!$ready) { throw 'Server startup failed. Check .demo-runtime/server-error.log.' }
    $tunnel = Start-Process $tunnelExe -ArgumentList 'tunnel','--url','http://127.0.0.1:5012','--no-autoupdate' -WindowStyle Hidden -RedirectStandardOutput (Join-Path $runtime 'tunnel.log') -RedirectStandardError (Join-Path $runtime 'tunnel-error.log') -PassThru
    @{server=$server.Id; tunnel=$tunnel.Id; serverStart=$server.StartTime.ToUniversalTime().ToString('o'); tunnelStart=$tunnel.StartTime.ToUniversalTime().ToString('o')} | ConvertTo-Json | Set-Content -LiteralPath $statePath
    for ($i = 0; $i -lt 40; $i++) {
        Start-Sleep -Milliseconds 500
        $log = Get-Content (Join-Path $runtime 'tunnel-error.log') -Raw -ErrorAction SilentlyContinue
        if ($log -match 'https://[a-z0-9-]+\.trycloudflare\.com') { Write-Output $Matches[0]; exit 0 }
    }
    throw 'Tunnel URL not ready. Check .demo-runtime/tunnel-error.log.'
} catch {
    Stop-Process -Id $server.Id -ErrorAction SilentlyContinue
    if ($tunnel) { Stop-Process -Id $tunnel.Id -ErrorAction SilentlyContinue }
    Remove-Item -LiteralPath $statePath -ErrorAction SilentlyContinue
    throw
} finally {
    Remove-Item Env:SECRET_KEY -ErrorAction SilentlyContinue
}
