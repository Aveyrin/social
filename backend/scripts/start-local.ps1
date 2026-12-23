$ErrorActionPreference = 'Stop'
$backend = Split-Path -Parent $PSScriptRoot
$frontend = [System.IO.Path]::GetFullPath((Join-Path $backend '..\app\social_frontend'))

function Start-LocalWindow([string]$title, [string]$directory, [string]$command) {
    $safeTitle = $title.Replace("'", "''")
    $safeDirectory = $directory.Replace("'", "''")
    $script = "`$Host.UI.RawUI.WindowTitle = '$safeTitle'; Set-Location -LiteralPath '$safeDirectory'; $command"
    $encoded = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($script))
    Start-Process -FilePath 'powershell.exe' -ArgumentList @('-NoProfile', '-NoExit', '-EncodedCommand', $encoded) -PassThru
}

function Get-ListenerOwner([int]$port) {
    $listeners = @(Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue)
    if ($listeners.Count -gt 0) { return $listeners[0].OwningProcess }
    return $null
}

function Test-Descendant([int]$processId, [int]$ancestorId) {
    while ($processId -gt 0) {
        if ($processId -eq $ancestorId) { return $true }
        $process = Get-CimInstance Win32_Process -Filter "ProcessId = $processId"
        if (-not $process -or $process.ParentProcessId -eq $processId) { break }
        $processId = [int]$process.ParentProcessId
    }
    return $false
}

try {
    if (-not (Test-Path -LiteralPath (Join-Path $backend 'node_modules\hardhat\package.json')) -or
        -not (Test-Path -LiteralPath (Join-Path $frontend 'node_modules\vite\package.json'))) {
        throw 'Dependencies are missing. Run npm ci in backend and app\social_frontend first.'
    }
    if ($null -ne (Get-ListenerOwner 8545)) {
        throw 'Port 8545 is already in use. Stop the existing service before starting a new test network.'
    }

    $nodeWindow = Start-LocalWindow 'Aveyrin - local blockchain' $backend 'npm run local:node'
    Write-Host "Started blockchain window (PID $($nodeWindow.Id)); waiting for its node on port 8545..."
    $deadline = (Get-Date).AddSeconds(90)
    $nodeReady = $false
    while ((Get-Date) -lt $deadline) {
        if ($nodeWindow.HasExited) { throw 'The blockchain window closed before the node started.' }
        $owner = Get-ListenerOwner 8545
        if ($null -ne $owner) {
            if (-not (Test-Descendant $owner $nodeWindow.Id)) {
                throw 'Another process took port 8545. No test publication was deployed.'
            }
            $nodeReady = $true
            break
        }
        Start-Sleep -Milliseconds 500
    }
    if (-not $nodeReady) {
        throw 'The node did not start within 90 seconds. Check the blockchain window for errors.'
    }

    $deployWindow = Start-LocalWindow 'Aveyrin - test publication' $backend 'npm run local:deploy'
    $siteWindow = Start-LocalWindow 'Aveyrin - website' $frontend 'npm run dev'
    Write-Host "Started publication window (PID $($deployWindow.Id)) and website window (PID $($siteWindow.Id))."
    Write-Host 'Copy the contract address from the publication window and open the URL shown in the website window.'
    Write-Host 'Keep the blockchain and website windows open while testing; stop each with Ctrl+C.'
} catch {
    Write-Error $_
    exit 1
}
