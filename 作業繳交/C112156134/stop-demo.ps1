$statePath = Join-Path $PSScriptRoot '.demo-runtime/processes.json'
if (Test-Path -LiteralPath $statePath) {
    $state = Get-Content -LiteralPath $statePath -Raw | ConvertFrom-Json
    foreach ($name in @('server', 'tunnel')) {
        $process = Get-Process -Id $state.$name -ErrorAction SilentlyContinue
        $startKey = $name + 'Start'
        if ($process -and $process.StartTime.ToUniversalTime().ToString('o') -eq $state.$startKey) {
            Stop-Process -Id $process.Id
        }
    }
    Remove-Item -LiteralPath $statePath
}
Write-Output 'Demo stopped.'
