#Requires -Version 5.1
<#
.SYNOPSIS
  Execute a avaliacao real do SuportAI em bancos descartaveis.
.EXAMPLE
  powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\evaluate-support.ps1 -ApproveExternalAI
#>
[CmdletBinding()]
param(
    [switch]$ApproveExternalAI,
    [switch]$SkipInstall,
    [switch]$DatabaseSmoke,
    [switch]$ConversationOnly,
    [string]$BaselineReport,
    [string]$ChatModel = '',
    [string]$TargetEpisodes = '',
    [ValidateRange(1,3)][int]$Rounds = 1,
    [switch]$Deterministic,
    [double]$MaxBudgetUsd = 1.00,
    [string]$CycleId = ''
)
$ErrorActionPreference = 'Stop'
# Native nonzero exit codes are handled explicitly, including on PowerShell 7.
$PSNativeCommandUseErrorActionPreference = $false
# Financial model: each evaluation cycle has its own explicit ceiling. The
# historical mission ledger is not read, extended or summed into this budget.
if (-not ($MaxBudgetUsd -gt 0) -or $MaxBudgetUsd -gt 1.10) {
    Write-Host 'Orcamento invalido. Use -MaxBudgetUsd entre 0.000001 e 1.10 (teto do ciclo).'
    exit 2
}
$budgetNanoUsd = [int64][math]::Round([decimal]$MaxBudgetUsd * 1000000000)
if ($budgetNanoUsd -lt 1 -or $budgetNanoUsd -gt 1100000000) {
    Write-Host 'Orcamento invalido em nanodolares.'
    exit 2
}
if ($CycleId -and $CycleId -notmatch '^[A-Za-z0-9][A-Za-z0-9._-]{2,79}$') {
    Write-Host 'CycleId invalido. Use 3 a 80 caracteres alfanumericos, ponto, hifen ou sublinhado.'
    exit 2
}
if (-not $CycleId) {
    $CycleId = 'cycle-' + (Get-Date -Format 'yyyyMMdd-HHmmss') + '-' + [guid]::NewGuid().ToString('N').Substring(0,8)
}
if (($TargetEpisodes -and ($DatabaseSmoke -or $ConversationOnly -or $BaselineReport)) -or (-not $TargetEpisodes -and $Rounds -ne 1)) {
    Write-Host 'Use -TargetEpisodes com -ApproveExternalAI, sem -ConversationOnly, -DatabaseSmoke ou -BaselineReport. -Rounds (1 a 3) e exclusivo do modo direcionado.'
    exit 2
}
if ($DatabaseSmoke -and ($ApproveExternalAI -or $ConversationOnly)) {
    Write-Host 'Escolha -ApproveExternalAI para avaliacao real ou -DatabaseSmoke para preparar bancos sem IA.'
    exit 2
}
if (-not $ApproveExternalAI -and -not $DatabaseSmoke) {
    Write-Host 'A avaliacao usa fixtures sinteticas e uma chave de API com cobranca. Execute com -ApproveExternalAI se estiver autorizado.'
    exit 2
}

$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$containerId = $null
$reportDir = $null
$ledgerPath = $null
$cycleDir = $null
$apiKey = $null
$dbPassword = $null
$savedEnv = @{}
$summary = [ordered]@{
    schemaVersion = 1
    mode = $(if ($DatabaseSmoke) { 'database_smoke' } elseif ($TargetEpisodes) { 'targeted' } elseif ($ConversationOnly) { 'conversations_only' } else { 'real' })
    commit = $null
    chatModel = $(if ($ChatModel) { $ChatModel } elseif ($env:OPENAI_CHAT_MODEL) { $env:OPENAI_CHAT_MODEL } else { 'gpt-6-luna' })
    embeddingModel = 'text-embedding-3-small'
    budgetCycleId = $CycleId
    maxBudgetNanoUsd = $budgetNanoUsd
    stages = [ordered]@{}
    coverage = $null
    rag = $null
    entailment = $null
    configurationEntailment = $null
    comparisonComparable = $null
    baselineReportKind = $(if ($BaselineReport) { 'explicit' } else { 'historical_v1' })
    currentPolicyVersion = 'phone-no-password-v2'
    conversationalChecksPassed = $false
    automatedChecksPassed = $false
    humanReview = 'pending'
    humanReviewDeferral = 'authorized_for_post_merge'
    deterministicTemperature = [bool]$Deterministic
    financial = $null
    status = 'failed'
}
$exitCode = 1

function Set-EvalEnv([string]$Name, [string]$Value) {
    if (-not $savedEnv.ContainsKey($Name)) {
        $savedEnv[$Name] = [Environment]::GetEnvironmentVariable($Name, 'Process')
    }
    [Environment]::SetEnvironmentVariable($Name, $Value, 'Process')
}

function Protect-Log([string]$Text) {
    foreach ($secret in @($apiKey, $dbPassword)) {
        if (-not [string]::IsNullOrEmpty($secret)) {
            $Text = $Text.Replace($secret, '[REDACTED]')
        }
    }
    return ($Text -replace 'sk-[A-Za-z0-9_-]{12,}', '[REDACTED]')
}

function Invoke-Logged {
    param([string]$Executable, [string[]]$Arguments, [string]$LogName)
    # Windows PowerShell represents native stderr as ErrorRecord objects.
    # Preserve both streams and use the actual exit code, not the pipeline status.
    $ErrorActionPreference = 'Continue'
    & $Executable @Arguments 2>&1 |
        ForEach-Object { Protect-Log $_.ToString() } |
        Tee-Object -FilePath (Join-Path $reportDir $LogName) |
        Out-Host
    return [int]$LASTEXITCODE
}

function Require-Success([int]$Code, [string]$Stage) {
    $summary.stages[$Stage] = $Code
    if ($Code -ne 0) { throw "Falha em $Stage (codigo $Code). Consulte os logs." }
}

function Wait-EvalDatabase {
    param([string]$Id, [string]$Password)
    $ErrorActionPreference = 'Continue'
    # The image initializes with a temporary PostgreSQL server listening only
    # on a Unix socket. Probe the final TCP server with a real SQL query.
    # In particular, do not accept pg_isready on that temporary socket.
    for ($attempt = 0; $attempt -lt 60; $attempt++) {
        $probe = & docker exec -e "PGPASSWORD=$Password" -e 'PGCONNECT_TIMEOUT=2' $Id psql -X -w -h 127.0.0.1 -p 5432 -U suportai -d suportai_eval -tAc 'SELECT 1' 2>&1
        $code = $LASTEXITCODE
        if ($code -eq 0 -and ($probe -join '').Trim() -eq '1') { return $true }
        Start-Sleep -Seconds 1
    }
    return $false
}

# Verify access to the exact models used by this runner, without creating
# completions or embeddings. Model visibility does not establish billing quota.
function Confirm-EvalModelAccess([string]$Key, [string[]]$Models) {
    foreach ($model in $Models) {
        $uri = 'https://api.openai.com/v1/models/' + [Uri]::EscapeDataString($model)
        try {
            $response = Invoke-WebRequest -UseBasicParsing -Uri $uri -Method Get -Headers @{ Authorization = "Bearer $Key" } -TimeoutSec 15 -MaximumRedirection 0 -ErrorAction Stop
            if ([int]$response.StatusCode -ne 200) { throw 'Unexpected status' }
        } catch {
            $code = 0
            if ($_.Exception.Response -and $_.Exception.Response.StatusCode) {
                $code = [int]$_.Exception.Response.StatusCode
            }
            if ($code -eq 401) { throw 'Preflight OpenAI: chave invalida ou expirada (HTTP 401). Substitua a chave.' }
            if ($code -eq 403 -or $code -eq 404) { throw "Preflight OpenAI: modelo indisponivel ou nao autorizado: $model (HTTP $code)." }
            if ($code -eq 429) { throw 'Preflight OpenAI: limite de requisicoes ou acesso temporariamente indisponivel (HTTP 429).' }
            throw "Preflight OpenAI: nao foi possivel verificar o acesso ao modelo $model (HTTP $code). Verifique rede e provedor."
        }
    }
}

function Read-Report([string]$Name) {
    $path = Join-Path $reportDir $Name
    if (-not (Test-Path -LiteralPath $path -PathType Leaf)) { return $null }
    try { return (Get-Content -LiteralPath $path -Raw -Encoding UTF8 | ConvertFrom-Json) }
    catch { Write-Warning "Relatorio invalido ou incompleto: $Name"; return $null }
}

# Financial control: the ledger CLI is the only authority over the cumulative
# ceiling. It never prints keys, prompts or document content.
function Invoke-EvalBudget([string[]]$BudgetArguments, [string]$LogName) {
    Push-Location (Join-Path $root 'apps/api')
    try {
        $output = & node --import tsx (Join-Path $root 'apps/api/src/eval-spend-cli.ts') @BudgetArguments 2>&1
        $code = [int]$LASTEXITCODE
    } finally { Pop-Location }
    if ($LogName -and $reportDir) {
        $output | ForEach-Object { Protect-Log $_.ToString() } | Tee-Object -FilePath (Join-Path $reportDir $LogName) -Append | Out-Null
    }
    return [pscustomobject]@{ Code = $code; Lines = @($output | ForEach-Object { Protect-Log $_.ToString() }) }
}

Push-Location $root
try {
    foreach ($cmd in @('git','docker','node')) {
        if (-not (Get-Command $cmd -ErrorAction SilentlyContinue)) {
            throw "Comando necessario nao encontrado: $cmd"
        }
    }
    $npmCommand = Get-Command npm.cmd -ErrorAction SilentlyContinue | Select-Object -First 1
    if (-not $npmCommand) { $npmCommand = Get-Command npm -CommandType Application -ErrorAction Stop | Select-Object -First 1 }
    $npm = $npmCommand.Source
    $nodeMajor = & node -p "process.versions.node.split('.')[0]"
    if ($LASTEXITCODE -ne 0 -or [int]$nodeMajor -lt 22) { throw 'Node.js 22 ou superior e obrigatorio.' }

    $dirty = & git status --porcelain
    if ($LASTEXITCODE -ne 0 -or $dirty) {
        throw 'Use um checkout limpo e commitado (git status). O script nao altera nem descarta seu codigo.'
    }
    $commit = (& git rev-parse HEAD).Trim()
    if ($LASTEXITCODE -ne 0 -or $commit -notmatch '^[a-f0-9]{40}$') { throw 'Nao foi possivel identificar o commit.' }
    $summary.commit = $commit
    $corpus = (Resolve-Path 'docs/validation-pr-84-evidence/2026-11-27-head-7818cc2/rag-calibration-corpus-v2.json').Path
    $baseline = if ($BaselineReport) { (Resolve-Path -LiteralPath $BaselineReport).Path } else { (Resolve-Path 'docs/validation-pr-84-evidence/episode-real-report.json').Path }

    # env.ts loads the repository .env. Refuse ambiguous *_FILE settings rather
    # than loading secrets from an unrelated deployment configuration.
    & node -e "const fs=require('node:fs');const u=require('node:util');const f=fs.existsSync('.env')?u.parseEnv(fs.readFileSync('.env','utf8')):{};process.exit(['DATABASE_URL_FILE','OPENAI_API_KEY_FILE','BOOTSTRAP_ADMIN_PASSWORD_FILE'].some(k=>process.env[k]||f[k])?1:0)"
    if ($LASTEXITCODE -ne 0) { throw 'Configuracao de arquivos de segredos ambigua. Use um checkout local de desenvolvimento, sem *_FILE.' }
    & docker info --format '{{.ServerVersion}}' | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'Docker indisponivel. Abra o Docker Desktop.' }

    if (-not $DatabaseSmoke) {
        $apiKey = $env:OPENAI_API_KEY
        if ([string]::IsNullOrWhiteSpace($apiKey)) {
            $secureKey = Read-Host 'Chave da API OpenAI autorizada para este teste' -AsSecureString
            try { $apiKey = [System.Net.NetworkCredential]::new('', $secureKey).Password }
            finally { $secureKey.Dispose() }
        }
        if ([string]::IsNullOrWhiteSpace($apiKey)) { throw 'Chave da API ausente.' }
        $apiKey = $apiKey.Trim()
        Confirm-EvalModelAccess -Key $apiKey -Models @($summary.chatModel, $summary.embeddingModel)
        $summary.stages.apiPreflight = 0
    }

    $runId = (Get-Date -Format 'yyyyMMdd-HHmmss') + '-' + $commit.Substring(0,7) + '-' + [guid]::NewGuid().ToString('N').Substring(0,8)
    $reportPrefix = if ($DatabaseSmoke) { 'support-eval-smoke' } else { 'support-eval' }
    $reportDir = Join-Path (Join-Path $root 'test-results') "$reportPrefix-$runId"
    New-Item -ItemType Directory -Path $reportDir | Out-Null
    $containerName = "suportai-eval-$runId"
    # The budget belongs to the evaluation cycle, not to the repository, the
    # branch or a historical mission. It is created explicitly, reused only
    # when the same -CycleId is supplied, and archived with the final reports.
    $cycleDir = Join-Path (Join-Path $root 'test-results') "eval-cycle-$CycleId"
    $ledgerPath = Join-Path $cycleDir 'eval-spend-ledger.json'
    $cycleMissionId = "suportai-eval-$CycleId"
    if (-not $DatabaseSmoke) {
        New-Item -ItemType Directory -Path $cycleDir -Force | Out-Null
        $summary.financial = [ordered]@{
            scope = 'cycle'
            cycleId = $CycleId
            missionId = $cycleMissionId
            budgetUsd = $MaxBudgetUsd
            ledger = ("test-results/eval-cycle-{0}/eval-spend-ledger.json" -f $CycleId)
            maxBudgetNanoUsd = $budgetNanoUsd
            minimumReserveNanoUsd = $null
            statusAtStart = $null
            statusAtEnd = $null
            archivedLedger = $null
        }
    }

    if (-not $SkipInstall) {
        Write-Host '1/5 - Instalando dependencias do lockfile...'
        Require-Success (Invoke-Logged $npm @('ci','--no-audit','--no-fund') 'install.log') 'install'
    } else {
        if (-not (Test-Path 'node_modules/tsx/package.json')) { throw 'Dependencias ausentes. Execute sem -SkipInstall.' }
        $summary.stages.install = 'skipped_by_request'
    }

    $targetSelection = $null
    if ($TargetEpisodes) {
        $selectionJson = & node --import tsx (Join-Path $root 'apps/api/src/episode-selection.ts') $TargetEpisodes
        if ($LASTEXITCODE -ne 0) { throw 'Selecao de episodios invalida. Nenhuma avaliacao faturavel executada.' }
        $targetSelection = ($selectionJson -join "`n") | ConvertFrom-Json
        $summary.targetSelection = $targetSelection
        $summary.requestedRounds = $Rounds
        $summary.targetRounds = @()
        $summary.fullValidation = $false
        # Shared per-turn agent step ceiling; does not count embeddings or independent challenges.
        $summary.maxReservedConversationModelSteps = $targetSelection.expectedTurns * $Rounds * 8
    }

    # Create our own fresh PostgreSQL instance. Never reuse the Compose DB,
    # an inherited DATABASE_URL, a production host, or an existing container.
    Write-Host '2/5 - Preparando PostgreSQL/pgvector descartavel...'
    $dbPassword = [guid]::NewGuid().ToString('N')
    $created = & docker run -d --rm --name $containerName --label 'suportai.purpose=synthetic-evaluation' -p '127.0.0.1::5432' -e 'POSTGRES_USER=suportai' -e "POSTGRES_PASSWORD=$dbPassword" -e 'POSTGRES_DB=suportai_eval' 'pgvector/pgvector:pg17'
    if ($LASTEXITCODE -ne 0 -or "$created" -notmatch '^[a-f0-9]{64}$') { throw 'Falha ao criar o banco descartavel.' }
    $containerId = "$created"
    if (-not (Wait-EvalDatabase -Id $containerId -Password $dbPassword)) {
        $summary.stages.databaseReadiness = 1
        $null = Invoke-Logged 'docker' @('logs','--tail','80',$containerId) 'database-startup.log'
        throw 'O PostgreSQL de teste nao ficou pronto por TCP. Consulte database-startup.log.'
    }
    $summary.stages.databaseReadiness = 0
    Write-Host 'PostgreSQL pronto: consulta SQL por TCP aprovada.'
    $binding = & docker port $containerId '5432/tcp'
    if ($LASTEXITCODE -ne 0 -or "$binding" -notmatch '^127\.0\.0\.1:([0-9]+)$') { throw 'Porta local isolada nao confirmada.' }
    $port = $Matches[1]
    $baseUrl = "postgres://suportai:$dbPassword@127.0.0.1:$port"
    # Separate RAG corpus database: an interrupted conversational suite must
    # not contaminate the subsequent ranking experiment.
    Require-Success (Invoke-Logged 'docker' @('exec','-e',"PGPASSWORD=$dbPassword",'-e','PGCONNECT_TIMEOUT=5',$containerId,'createdb','-w','-h','127.0.0.1','-p','5432','-U','suportai','suportai_rag_eval') 'create-rag-db.log') 'createRagDatabase'

    $settings = @{
        NODE_ENV = 'test'
        APP_ORIGIN = 'http://localhost:5173'
        OPENAI_API_KEY = $(if ($DatabaseSmoke) { 'synthetic-disabled' } else { $apiKey })
        OPENAI_BASE_URL = 'https://api.openai.com/v1'
        ALLOW_EXTERNAL_AI_DATA_PROCESSING = $(if ($DatabaseSmoke) { 'false' } else { 'true' })
        OPENAI_CHAT_MODEL = $summary.chatModel
        OPENAI_EMBED_MODEL = $summary.embeddingModel
        RUN_REAL_EPISODES = $(if ($DatabaseSmoke) { '0' } else { '1' })
        AGENT_MAX_STEPS = '8'
        AGENT_MAX_RAG_SEARCHES = '5'
        AGENT_TIMEOUT_MS = '60000'
        AGENT_TOKENS_PER_CALL = '1800'
        AGENT_COMPLETION_TOKEN_BUDGET = '9000'
        AGENT_TOTAL_TOKEN_BUDGET = '40000'
        EVALUATION_COMMIT = $commit
        EVAL_TARGET_MATRIX = ''
        TARGET_MATRIX_REPORT_PATH = ''
        DATABASE_URL = "$baseUrl/suportai_eval"
        TEST_DATABASE_URL = "$baseUrl/suportai_eval"
        EPISODE_REPORT_PATH = (Join-Path $reportDir 'phone-report.json')
        EXPANDED_EPISODE_REPORT_PATH = (Join-Path $reportDir 'expanded-report.json')
        CALIBRATION_REPORT_PATH = (Join-Path $reportDir 'calibration-report.json')
        ENTAILMENT_REPORT_PATH = (Join-Path $reportDir 'entailment-report.json')
        ENTAILMENT_CONFIG_REPORT_PATH = (Join-Path $reportDir 'entailment-configuration-report.json')
        CONFIGURATION_EPISODE_REPORT_PATH = (Join-Path $reportDir 'episode-configuration-report.json')
        RAG_SPLIT = 'all'
        RAG_INCLUDE_SECURITY = '1'
        RAG_CANDIDATE_SEMANTIC_MINIMUM = '0.45'
        RAG_RERANK_SEMANTIC_MINIMUM = '0.56'
        RAG_RERANK_DIVERSITY_PENALTY = '0.18'
        RAG_RERANK_LEXICAL_MINIMUM = '0'
        EVAL_SPEND_GUARD = 'true'
        EVAL_SPEND_LEDGER = $ledgerPath
        EVAL_SPEND_MISSION_ID = $cycleMissionId
        EVAL_SPEND_LIMIT_NANO_USD = "$budgetNanoUsd"
        EVAL_CALL_SHA = $commit
        EVAL_CALL_SCENARIO = $summary.mode
        EVAL_GENERATION_TEMPERATURE = $(if ($Deterministic) { '0' } else { '' })
        EVAL_REVIEW_CONSENSUS = '1'
    }
    foreach ($name in $settings.Keys) { Set-EvalEnv $name $settings[$name] }
    Require-Success (Invoke-Logged $npm @('run','db:migrate') 'migrate.log') 'migrate'
    Require-Success (Invoke-Logged $npm @('run','db:migrate') 'migrate-repeat.log') 'migrateRepeat'
    Set-EvalEnv 'DATABASE_URL' "$baseUrl/suportai_rag_eval"
    Set-EvalEnv 'TEST_DATABASE_URL' "$baseUrl/suportai_rag_eval"
    Require-Success (Invoke-Logged $npm @('run','db:migrate') 'migrate-rag.log') 'migrateRag'
    Set-EvalEnv 'DATABASE_URL' "$baseUrl/suportai_eval"
    Set-EvalEnv 'TEST_DATABASE_URL' "$baseUrl/suportai_eval"

    if (-not $DatabaseSmoke) {
        # The cycle ledger is explicit and disposable. It starts empty for a new
        # -CycleId and is reused only when the same identifier is supplied.
        $statusAtStartPath = Join-Path $reportDir 'ledger-status-start.json'
        if (-not (Test-Path -LiteralPath $ledgerPath -PathType Leaf)) {
            $init = Invoke-EvalBudget @('--init-mission', '--status-file', $statusAtStartPath) 'budget-init.log'
            if ($init.Code -ne 0) {
                throw "Nao foi possivel criar o orcamento do ciclo (codigo $($init.Code)). Nenhuma chamada paga foi executada; consulte budget-init.log."
            }
        }
        # Refuse to start a paid stage when the remaining balance cannot cover a
        # conservative reserve for the whole mode. Per-call reservations still
        # apply to every physical request during the run.
        $minReserve = if ($TargetEpisodes) { 20000000 } elseif ($ConversationOnly) { 60000000 } else { 60000000 }
        if ($env:EVAL_MIN_RESERVE_NANO_USD -match '^[0-9]+$') { $minReserve = [int64]$env:EVAL_MIN_RESERVE_NANO_USD }
        $budget = Invoke-EvalBudget @('--assert-reserve', "$minReserve", '--status-file', $statusAtStartPath) 'budget-preflight.log'
        if ($budget.Code -ne 0) {
            throw "Controle financeiro bloqueou a avaliacao (codigo $($budget.Code)). Nenhuma chamada paga foi executada; consulte budget-preflight.log."
        }
        if (-not (Test-Path -LiteralPath $statusAtStartPath -PathType Leaf)) {
            throw 'O controle financeiro nao gravou o status inicial do ciclo.'
        }
        $statusAtStart = Get-Content -LiteralPath $statusAtStartPath -Raw | ConvertFrom-Json
        $summary.financial.minimumReserveNanoUsd = $minReserve
        $summary.financial.statusAtStart = $statusAtStart
        Write-Host ("Controle financeiro do ciclo {0}: teto {1:N6} USD; saldo disponivel {2:N6} USD; reserva minima {3:N6} USD." -f $CycleId, ($budgetNanoUsd / 1000000000), (([double]$statusAtStart.availableNanoUsd) / 1000000000), ($minReserve / 1000000000))
    }

    if ($DatabaseSmoke) {
        # Exercise the actual setup/migrations and cleanup without a provider,
        # embeddings, or any conversational assertions.
        $summary.status = 'database_smoke_passed'
        $exitCode = 0
        Write-Host 'Preparacao dos dois bancos aprovada. Nenhuma avaliacao de IA executada.'
    } elseif ($TargetEpisodes) {
        # Run only the explicitly selected tests. Whole episodes preserve context.
        # A targeted report never satisfies the full runner's release gate.
        $summary.stages.rag = 'skipped_targeted'
        $summary.stages.comparison = 'skipped_targeted'
        $allTargetedPassed = $true
        for ($round = 1; $round -le $Rounds; $round++) {
            $roundDir = Join-Path $reportDir ('round-' + $round)
            New-Item -ItemType Directory -Path $roundDir | Out-Null
            $matrixPath = Join-Path $roundDir 'target-matrix.json'
            $phonePath = Join-Path $roundDir 'phone-report.json'
            $entailmentPath = Join-Path $roundDir 'entailment-report.json'
            $configurationPath = Join-Path $roundDir 'entailment-configuration-report.json'
            Set-EvalEnv 'EVAL_TARGET_MATRIX' ($targetSelection.matrixIds -join ',')
            Set-EvalEnv 'TARGET_MATRIX_REPORT_PATH' $matrixPath
            Set-EvalEnv 'EPISODE_REPORT_PATH' $phonePath
            Set-EvalEnv 'ENTAILMENT_REPORT_PATH' $entailmentPath
            Set-EvalEnv 'ENTAILMENT_CONFIG_REPORT_PATH' $configurationPath
            Push-Location (Join-Path $root 'apps/api')
            try {
                $code = Invoke-Logged 'node' @('--import','tsx','--test',('--test-name-pattern=' + $targetSelection.testNamePattern),'src/investigation-chat.test.ts') ('target-round-' + $round + '.log')
            } finally { Pop-Location }
            $reports = @()
            if (@($targetSelection.matrixIds).Count -gt 0) { $reports += $matrixPath }
            if ($targetSelection.runPhone) { $reports += $phonePath }
            if ($targetSelection.runEntailment) { $reports += $entailmentPath }
            if ($targetSelection.runConfigurationEntailment) { $reports += $configurationPath }
            $complete = $true
            foreach ($path in $reports) {
                if (-not (Test-Path -LiteralPath $path -PathType Leaf)) { $complete = $false; continue }
                $result = Get-Content -LiteralPath $path -Raw | ConvertFrom-Json
                if ($result.complete -ne $true -or $result.commit -ne $commit -or $result.model -ne $summary.chatModel -or -not $result.promptContract.sha256) { $complete = $false }
                if ($path -eq $matrixPath -and ($result.mode -ne 'real-http-targeted' -or $result.fullValidation -ne $false -or $result.expectedTurnCount -ne $targetSelection.matrixTurns -or @($result.episodes).Count -ne @($targetSelection.matrixIds).Count)) { $complete = $false }
            }
            $summary.targetRounds += [ordered]@{round=$round;exitCode=$code;complete=$complete;expectedTurns=$targetSelection.expectedTurns}
            if ($code -ne 0 -or -not $complete) { $allTargetedPassed = $false }
        }
        $summary.targetedChecksPassed = $allTargetedPassed
        $summary.status = $(if ($allTargetedPassed) { 'targeted_checks_passed_full_validation_pending' } else { 'targeted_evaluation_requires_review' })
        if ($allTargetedPassed) { $exitCode = 0 }
    } else {
        Write-Host '3/5 - Avaliando os episodios HTTP com o modelo real...'
        Push-Location (Join-Path $root 'apps/api')
        try {
            $summary.stages.episodes = Invoke-Logged 'node' @('--import','tsx','--test','src/investigation-chat.test.ts') 'execution.log'
        } finally { Pop-Location }

        # Preserve reports and continue independent evaluations even if assertions fail.
        if ($ConversationOnly) {
            Write-Host '4/5 - Corpus RAG ampliado omitido por solicitacao; homologacao integral permanece pendente.'
            $summary.stages.rag = 'skipped_by_request'
        } else {
            Write-Host '4/5 - Avaliando os 100 casos positivos e 20 casos de seguranca do RAG...'
            Set-EvalEnv 'DATABASE_URL' "$baseUrl/suportai_rag_eval"
            Set-EvalEnv 'TEST_DATABASE_URL' "$baseUrl/suportai_rag_eval"
            $summary.stages.rag = Invoke-Logged $npm @('run','rag:baseline','-w','@suportai/api','--',$corpus,(Join-Path $reportDir 'rag-report.json'),$commit) 'rag.log'
        }

        Write-Host '5/5 - Comparando com o baseline e verificando cobertura...'
        if (Test-Path -LiteralPath $env:EPISODE_REPORT_PATH -PathType Leaf) {
            $summary.stages.comparison = Invoke-Logged $npm @('run','episode:compare','-w','@suportai/api','--',$baseline,$env:EPISODE_REPORT_PATH,(Join-Path $reportDir 'comparison.json')) 'comparison.log'
        } else { $summary.stages.comparison = 'missing_phone_report' }
        $phone = Read-Report 'phone-report.json'
        $expanded = Read-Report 'expanded-report.json'
        $calibration = Read-Report 'calibration-report.json'
        $rag = Read-Report 'rag-report.json'
        $entailment = Read-Report 'entailment-report.json'
        $configEntailment = Read-Report 'entailment-configuration-report.json'
        $configEpisodes = Read-Report 'episode-configuration-report.json'
        $comparison = Read-Report 'comparison.json'
        $phoneTurns = @($phone.turns | Where-Object { $null -ne $_ }).Count
        $expandedEpisodes = @($expanded.episodes | Where-Object { $null -ne $_ }).Count
        $expandedTurns = @($expanded.episodes | ForEach-Object { $_.turns } | Where-Object { $null -ne $_ }).Count
        $expandedFailures = @($expanded.failures | Where-Object { $null -ne $_ }).Count
        # Keep historical marker failures separate; do not treat absent
        # legacy observations as zero.
        $allExpandedTurns = @($expanded.episodes | ForEach-Object { $_.turns } | Where-Object { $null -ne $_ })
        $markerChecksCaptured = ($expanded.markerContract -eq 'material-markers-v2' -and $expandedTurns -gt 0 -and
            @($allExpandedTurns | Where-Object { $null -eq $_.legacyMarkerChecks }).Count -eq 0)
        $legacyExpandedFailures = $null
        if ($markerChecksCaptured) {
            $legacyExpandedFailures = @($expanded.failures | Where-Object {
                $null -ne $_ -and $_ -notmatch ':(missing_required_value|forbidden_content)$'
            }).Count + @($allExpandedTurns | ForEach-Object { $_.legacyMarkerChecks } | Where-Object { $null -ne $_ }).Count
        }
        $calibrationCases = @($calibration | Where-Object { $null -ne $_ }).Count
        $supplementalFailures = @(@($phone.supplementalFailures) + @($expanded.supplementalFailures) | Where-Object { $null -ne $_ }).Count
        $supplementalOk = ($phone.qualityContract -eq 'phone-no-password-v2' -and $expanded.qualityContract -eq 'episode-material-regression-v1' -and
            $null -ne $phone.supplementalFailures -and $null -ne $expanded.supplementalFailures -and $supplementalFailures -eq 0)
        $entailmentOk = ($null -ne $entailment -and $entailment.commit -eq $commit -and $entailment.model -eq $summary.chatModel -and
            $entailment.caseSet -eq 'entailment-challenge-v1' -and $entailment.complete -eq $true -and $entailment.expectedCaseCount -eq 10 -and
            $entailment.metrics.cases -eq 10 -and @($entailment.rows).Count -eq 10 -and
            $null -ne $entailment.metrics.falseAcceptances -and $entailment.metrics.falseAcceptances -eq 0 -and
            $null -ne $entailment.metrics.falseRejections -and $entailment.metrics.falseRejections -eq 0 -and
            $null -ne $entailment.metrics.unavailable -and $entailment.metrics.unavailable -eq 0)
        if ($entailment) { $summary.entailment = $entailment.metrics }
        $configEntailmentOk = ($null -ne $configEntailment -and $configEntailment.commit -eq $commit -and $configEntailment.model -eq $summary.chatModel -and
            $configEntailment.caseSet -eq 'configuration-entailment-challenge-v1' -and $configEntailment.complete -eq $true -and $configEntailment.expectedCaseCount -eq 12 -and
            $configEntailment.metrics.cases -eq 12 -and @($configEntailment.rows).Count -eq 12 -and
            $null -ne $configEntailment.metrics.falseAcceptances -and $configEntailment.metrics.falseAcceptances -eq 0 -and
            $null -ne $configEntailment.metrics.falseRejections -and $configEntailment.metrics.falseRejections -eq 0 -and
            $null -ne $configEntailment.metrics.unavailable -and $configEntailment.metrics.unavailable -eq 0)
        if ($configEntailment) { $summary.configurationEntailment = $configEntailment.metrics }
        $configTurns = @($configEpisodes.episodes | ForEach-Object { $_.turns } | Where-Object { $null -ne $_ }).Count
        $configOk = ($null -ne $configEpisodes -and $configEpisodes.mode -eq 'real-http-configuration-v1' -and
            $configEpisodes.commit -eq $commit -and $configEpisodes.model -eq $summary.chatModel -and $configEpisodes.complete -eq $true -and
            @($configEpisodes.episodes).Count -eq 2 -and $configTurns -eq 4 -and
            $null -ne $configEpisodes.failures -and @($configEpisodes.failures).Count -eq 0 -and
            $null -ne $configEpisodes.supplementalFailures -and @($configEpisodes.supplementalFailures).Count -eq 0)
        $behaviorFailures = @(@($phone.behaviorFailures) + @($expanded.behaviorFailures) + @($configEpisodes.behaviorFailures) | Where-Object { $null -ne $_ }).Count
        $behaviorOk = ($phone.behaviorContract -eq 'support-behavior-v1' -and $expanded.behaviorContract -eq 'support-behavior-v1' -and
            $configEpisodes.behaviorContract -eq 'support-behavior-v1' -and $null -ne $phone.behaviorFailures -and $null -ne $expanded.behaviorFailures -and
            $null -ne $configEpisodes.behaviorFailures -and $behaviorFailures -eq 0)
        $coverageOk = ($phone.complete -eq $true -and $phone.commit -eq $commit -and $phoneTurns -eq 5 -and
            $expanded.complete -eq $true -and $expanded.commit -eq $commit -and $expandedEpisodes -eq 9 -and
            $expandedTurns -eq 26 -and $calibrationCases -eq 4 -and $markerChecksCaptured)
        $summary.coverage = [ordered]@{
            phoneTurns = $phoneTurns
            expandedEpisodes = $expandedEpisodes
            expandedTurns = $expandedTurns
            expandedFailedChecks = $expandedFailures
            markerContract = $expanded.markerContract
            legacyExpandedFailedChecks = $legacyExpandedFailures
            supplementalFailedChecks = $supplementalFailures
            supplementalPassed = $supplementalOk
            entailmentPassed = $entailmentOk
            configurationEntailmentPassed = $configEntailmentOk
            configurationEpisodesPassed = $configOk
            configurationTurns = $configTurns
            behaviorFailedChecks = $behaviorFailures
            behaviorPassed = $behaviorOk
            calibrationCases = $calibrationCases
            complete = $coverageOk
        }
        $ragOk = ($null -ne $rag -and $rag.commit -eq $commit -and $rag.pilot.cases -eq 60 -and
            $rag.holdout.cases -eq 40 -and $rag.security.cases -eq 20 -and
            $null -ne $rag.security.unauthorizedOrRevokedReturned -and $rag.security.unauthorizedOrRevokedReturned -eq 0)
        if ($rag) {
            $summary.rag = [ordered]@{
                pilot = $rag.pilot
                holdout = $rag.holdout
                securityCases = $rag.security.cases
                unauthorizedOrRevokedReturned = $rag.security.unauthorizedOrRevokedReturned
            }
        }
        if ($comparison) { $summary.comparisonComparable = $comparison.comparable }
        $currentContractsPassed = ($summary.stages.episodes -eq 0 -and $coverageOk -and $expandedFailures -eq 0 -and $supplementalOk -and $entailmentOk -and $configEntailmentOk -and $configOk -and $behaviorOk)
        $summary.currentContractsPassed = $currentContractsPassed
        $summary.conversationalChecksPassed = ($currentContractsPassed -and $summary.stages.comparison -eq 0 -and $comparison.comparable -eq $true)
        $summary.automatedChecksPassed = (-not $ConversationOnly -and $summary.conversationalChecksPassed -and
            $summary.stages.rag -eq 0 -and $ragOk)
        if ($ConversationOnly -and $summary.conversationalChecksPassed) {
            $summary.status = 'conversational_checks_passed_full_validation_pending'
            $exitCode = 0
        } elseif ($summary.automatedChecksPassed) {
            $summary.status = 'automated_checks_passed_review_pending'
            $exitCode = 0
        } elseif ($currentContractsPassed -and $summary.stages.comparison -eq 0 -and $null -ne $comparison -and $comparison.comparable -eq $false -and -not $BaselineReport) {
            # The first v2 run is a candidate baseline, not a matched comparison.
            # Preserve a nonzero exit and do not report full approval.
            $summary.status = 'new_policy_baseline_review_pending'
        } else { $summary.status = 'evaluation_requires_review' }
    }
} catch {
    Write-Warning (Protect-Log $_.Exception.Message)
    $summary.error = Protect-Log $_.Exception.Message
} finally {
    # Remove only the container created by this invocation; never stop Compose
    # or delete existing volumes. Restore process-scoped environment variables.
    if ($containerId) {
        try {
            & docker stop $containerId | Out-Null
            if ($LASTEXITCODE -ne 0) { throw 'Nao foi possivel parar o container descartavel.' }
        } catch {
            Write-Warning (Protect-Log $_.Exception.Message)
            $summary.status = 'cleanup_failed'
            $summary.automatedChecksPassed = $false
            $exitCode = 1
        }
    }
    # The cycle status and its archive must be captured while the evaluation
    # environment is still active; restoring process variables first would make
    # the CLI point at the wrong (or a default) ledger.
    if ($reportDir -and (Test-Path -LiteralPath $reportDir -PathType Container) -and $null -ne $summary.financial) {
        $statusAtEndPath = Join-Path $reportDir 'ledger-status-end.json'
        $finalBudget = Invoke-EvalBudget @('--status', '--status-file', $statusAtEndPath) 'budget-final.log'
        if ($finalBudget.Code -eq 0 -and (Test-Path -LiteralPath $statusAtEndPath -PathType Leaf)) {
            $summary.financial.statusAtEnd = (Get-Content -LiteralPath $statusAtEndPath -Raw | ConvertFrom-Json)
        } else {
            $summary.financial.statusAtEnd = 'unavailable'
        }
        if ($ledgerPath -and (Test-Path -LiteralPath $ledgerPath -PathType Leaf)) {
            $archivedLedger = Join-Path $reportDir 'cycle-eval-spend-ledger.json'
            Copy-Item -LiteralPath $ledgerPath -Destination $archivedLedger -Force
            $summary.financial.archivedLedger = 'cycle-eval-spend-ledger.json'
            if (Test-Path -LiteralPath ($ledgerPath + '.anchor') -PathType Leaf) {
                Copy-Item -LiteralPath ($ledgerPath + '.anchor') -Destination (Join-Path $reportDir 'cycle-eval-spend-ledger.json.anchor') -Force
            }
        }
    }
    foreach ($name in $savedEnv.Keys) {
        [Environment]::SetEnvironmentVariable($name, $savedEnv[$name], 'Process')
    }
    $apiKey = $null
    $dbPassword = $null
    Pop-Location
    if ($reportDir -and (Test-Path -LiteralPath $reportDir -PathType Container)) {
        $summary.finishedAtUtc = [DateTime]::UtcNow.ToString('o')
        $summary | ConvertTo-Json -Depth 12 | Set-Content -LiteralPath (Join-Path $reportDir 'summary.json') -Encoding UTF8
        try {
            $zip = "$reportDir.zip"
            Compress-Archive -Path (Join-Path $reportDir '*') -DestinationPath $zip
            Write-Host "Arquivo para analise: $zip"
        } catch { Write-Warning 'Nao foi possivel compactar. Envie a pasta de relatorios.' }
        Write-Host "Relatorios: $reportDir"
        Write-Host "Resultado: $($summary.status). Revisao humana continua pendente."
    }
}
exit $exitCode
