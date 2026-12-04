/**
 * Operator CLI for the mission financial ledger.
 *
 * Usage:
 *   node --import tsx src/eval-spend-cli.ts [--status] [--json]
 *   node --import tsx src/eval-spend-cli.ts --assert-reserve <nanoUsd>
 *   node --import tsx src/eval-spend-cli.ts --expand-limit <authorizationId>
 *   node --import tsx src/eval-spend-cli.ts --init-mission
 *   node --import tsx src/eval-spend-cli.ts --seed-premission <nanoUsd> --note <text>
 *
 * `--init-mission` is the only way to create a brand-new ledger. Without it a
 * missing ledger fails closed, so another machine cannot reset the budget.
 * `--expand-limit` applies the single authorized US$ 0,30 extension to an
 * existing US$ 0,80 mission ledger.
 *
 * Exit codes: 0 ok, 2 invalid/blocked, 3 insufficient balance.
 * Never prints keys, prompts or document content.
 */
import {EvalSpendError, EvalSpendLedger, evalGuardConfig} from './eval-spend-ledger.js';
import fs from 'node:fs';

function argValue(name: string): string | null {
  const index = process.argv.indexOf(name);
  return index >= 0 && process.argv[index + 1] ? process.argv[index + 1] : null;
}

function microToDisplay(nanoUsd: number): string {
  return 'US$ ' + (nanoUsd / 1_000_000_000).toFixed(6);
}

function printStatus(status: ReturnType<EvalSpendLedger['status']>, json: boolean): void {
  const statusFile = argValue('--status-file');
  if (statusFile) {
    // Machine-readable, sanitized snapshot for the evaluation runner.
    fs.writeFileSync(statusFile, JSON.stringify(status, null, 2) + '\n', {encoding: 'utf8', mode: 0o600});
  }
  if (json) {
    process.stdout.write(JSON.stringify(status) + '\n');
    return;
  }
  process.stdout.write([
    'Missão: ' + status.missionId,
    'Limite autorizado: ' + microToDisplay(status.limitNanoUsd),
    'Pré-missão (histórico contabilizado): ' + microToDisplay(status.preMissionNanoUsd),
    'Custo reconciliado: ' + microToDisplay(status.settledNanoUsd),
    'Reservas pendentes: ' + microToDisplay(status.pendingNanoUsd),
    'Comprometido: ' + microToDisplay(status.committedNanoUsd),
    'Saldo disponível: ' + microToDisplay(status.availableNanoUsd),
    'Chamadas: ' + status.settledCount + ' reconciliadas, ' + status.reservedCount +
      ' reservadas, ' + status.unreconciledCount + ' não reconciliadas'
  ].join('\n') + '\n');
}

function ledgerFromEnv(): EvalSpendLedger {
  const createIfMissing = process.argv.includes('--init-mission');
  const config = evalGuardConfig();
  if (!config) {
    // The CLI is also usable without the guard: it targets the default ledger.
    return new EvalSpendLedger({createIfMissing});
  }
  return new EvalSpendLedger({
    path: config.ledgerPath,
    missionId: config.missionId,
    limitNanoUsd: config.limitNanoUsd,
    sha: config.sha,
    scenario: config.scenario,
    createIfMissing
  });
}

try {
  const ledger = ledgerFromEnv();
  const extend = argValue('--expand-limit');
  if (extend !== null) {
    const status = ledger.expandLimit({authorizationId: extend});
    printStatus(status, process.argv.includes('--json'));
    process.stdout.write('Limite estendido uma única vez para a missão.\n');
    process.exit(0);
  }
  const seed = argValue('--seed-premission');
  if (seed !== null) {
    if (!/^[0-9]+$/.test(seed)) throw new Error('--seed-premission requires integer nanodollars');
    const status = ledger.seedPreMission(Number(seed), argValue('--note') ?? 'historical evaluation consumption');
    printStatus(status, process.argv.includes('--json'));
    process.exit(0);
  }
  const reserve = argValue('--assert-reserve');
  if (reserve !== null) {
    if (!/^[0-9]+$/.test(reserve)) throw new Error('--assert-reserve requires integer nanodollars');
    const required = Number(reserve);
    const status = ledger.status();
    if (status.limitNanoUsd !== ledger.limitNanoUsd) {
      throw new EvalSpendError('limit_expansion_required',
        'apply the authorized limit extension with --expand-limit before any paid evaluation');
    }
    if (status.availableNanoUsd < required) {
      process.stderr.write('Saldo insuficiente: disponível ' + microToDisplay(status.availableNanoUsd) +
        ', reserva necessária ' + microToDisplay(required) + ' nUSD\n');
      process.exit(3);
    }
    printStatus(status, process.argv.includes('--json'));
    process.stdout.write('Reserva mínima verificada: ' + microToDisplay(required) + '\n');
    process.exit(0);  }
  printStatus(ledger.status(), process.argv.includes('--json'));
  process.exit(0);
} catch (error) {
  if (error instanceof EvalSpendError) {
    process.stderr.write(error.message + '\n');
    process.exit(2);
  }
  process.stderr.write('Falha no controle financeiro: ' + (error instanceof Error ? error.message : 'erro desconhecido') + '\n');
  process.exit(2);
}
