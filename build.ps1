param(
    [ValidateSet('all','chrome','firefox')]
    [string]$Target = 'all',
    [switch]$Zip
)
$buildArguments = @($Target)
if ($Zip) { $buildArguments += '--zip' }
node (Join-Path $PSScriptRoot 'scripts/build.mjs') @buildArguments
if ($LASTEXITCODE -ne 0) { throw "PESUClaw build failed" }
