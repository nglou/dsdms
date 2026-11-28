# Usage: .\smoke-test.ps1 -BaseUrl https://localhost -User admin -Password secret
# Windows PowerShell 5.1 compatible. Accepts self-signed certificates. Exits non-zero on any failure.
param(
    [Parameter(Mandatory = $true)][string]$BaseUrl,
    [Parameter(Mandatory = $true)][string]$User,
    [Parameter(Mandatory = $true)][string]$Password
)
$ErrorActionPreference = 'Stop'
$BaseUrl = $BaseUrl.TrimEnd('/')

# Windows PowerShell 5.1 has no -SkipCertificateCheck: trust all certificates for this process only.
if (-not ([System.Management.Automation.PSTypeName]'TrustAllCertsPolicy').Type) {
    Add-Type @"
using System.Net;
using System.Security.Cryptography.X509Certificates;
public class TrustAllCertsPolicy : ICertificatePolicy {
    public bool CheckValidationResult(ServicePoint sp, X509Certificate cert, WebRequest req, int problem) { return true; }
}
"@
}
[System.Net.ServicePointManager]::CertificatePolicy = New-Object TrustAllCertsPolicy
[System.Net.ServicePointManager]::SecurityProtocol = [System.Net.SecurityProtocolType]::Tls12

function Fail([string]$Message) {
    Write-Host "FAIL: $Message"
    exit 1
}

$session = New-Object Microsoft.PowerShell.Commands.WebRequestSession
try {
    $health = Invoke-WebRequest -Uri "$BaseUrl/actuator/health" -UseBasicParsing -WebSession $session -TimeoutSec 15
    $healthText = if ($health.Content -is [byte[]]) { [System.Text.Encoding]::UTF8.GetString($health.Content) } else { [string]$health.Content }
    if ($healthText -notmatch '"status"\s*:\s*"UP"') { Fail "health is not UP: $healthText" }
    Write-Host 'OK: health UP'

    $csrf = Invoke-WebRequest -Uri "$BaseUrl/api/v1/auth/csrf" -UseBasicParsing -WebSession $session -TimeoutSec 15
    $cookie = $session.Cookies.GetCookies([Uri]$BaseUrl) | Where-Object { $_.Name -eq 'XSRF-TOKEN' } | Select-Object -First 1
    if (-not $cookie) { Fail 'no XSRF-TOKEN cookie' }
    Write-Host 'OK: csrf cookie'

    $body = @{ username = $User; password = $Password } | ConvertTo-Json -Compress
    $login = Invoke-WebRequest -Uri "$BaseUrl/api/v1/auth/login" -Method Post -UseBasicParsing -WebSession $session `
        -Headers @{ 'X-XSRF-TOKEN' = $cookie.Value } -ContentType 'application/json' -Body $body -TimeoutSec 15
    if ($login.StatusCode -ne 200) { Fail "login returned $($login.StatusCode)" }
    Write-Host 'OK: login 200'

    $me = Invoke-WebRequest -Uri "$BaseUrl/api/v1/auth/me" -UseBasicParsing -WebSession $session -TimeoutSec 15
    if ($me.StatusCode -ne 200) { Fail "me returned $($me.StatusCode)" }
    Write-Host 'OK: me 200'

    # Log out again so the test leaves no session behind (login replaced the CSRF token, so read it again).
    $cookie = $session.Cookies.GetCookies([Uri]$BaseUrl) | Where-Object { $_.Name -eq 'XSRF-TOKEN' } | Select-Object -First 1
    $logout = Invoke-WebRequest -Uri "$BaseUrl/api/v1/auth/logout" -Method Post -UseBasicParsing -WebSession $session `
        -Headers @{ 'X-XSRF-TOKEN' = $cookie.Value } -TimeoutSec 15
    if ($logout.StatusCode -ne 204) { Fail "logout returned $($logout.StatusCode)" }
    Write-Host 'OK: logout 204'
}
catch {
    Fail $_.Exception.Message
}
Write-Host 'SMOKE TEST PASSED'
exit 0
