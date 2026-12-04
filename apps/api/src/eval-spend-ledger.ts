import {createHash} from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/**
 * Cumulative financial ceiling for real (paid) evaluations.
 *
 * The product budgets in `agent-budget.ts` limit steps and tokens per turn; they
 * are not a monetary ceiling. This module is the single, persistent ledger for
 * the authorized mission budget. Every billable provider request reserves its
 * conservative maximum cost before the request is sent and is reconciled with
 * the provider-reported usage afterwards.
 *
 * Amounts are integer nanodollars (1 USD = 1_000_000_000 nUSD). Rates in the
 * verified price table are exact integer values per token, so no floating point
 * arithmetic participates in the ceiling check.
 */

export const EVAL_SPEND_MISSION_ID = 'suportai-estabilizacao-luna-2026-12';
/**
 * Absolute ceiling authorized for the mission: US$ 1,10 (US$ 0,80 original +
 * US$ 0,30 explicitly authorized on 2026-12-04). The previous ceiling is kept
 * separate because a mission ledger created before the extension must be
 * upgraded explicitly, never silently reset.
 */
export const EVAL_SPEND_LIMIT_NANO_USD = 1_100_000_000;
export const EVAL_SPEND_PREVIOUS_LIMIT_NANO_USD = 800_000_000;
export const EVAL_SPEND_EXTENSION_NANO_USD = EVAL_SPEND_LIMIT_NANO_USD - EVAL_SPEND_PREVIOUS_LIMIT_NANO_USD;
export const EVAL_SPEND_SCHEMA_VERSION = 1;
const LOCK_TIMEOUT_MS = 10_000;
const LOCK_STALE_MS = 30_000;

export type PaidOperation =
  | 'generation'
  | 'semantic_interpretation'
  | 'independent_review'
  | 'entailment_audit'
  | 'classification'
  | 'embedding';

export type RateCard = {
  model: string;
  inputNanoPerToken: number;
  outputNanoPerToken: number;
  longContextInputNanoPerToken: number;
  longContextOutputNanoPerToken: number;
  longContextThresholdTokens: number;
  source: string;
  verifiedOn: string;
  notes: string;
};

/**
 * Verified tariffs (platform.openai.com/docs/pricing, read on 2026-12-01).
 * Standard tier, per 1M tokens: gpt-6-luna 0.10 input / 0.50 output
 * (0.20 / 0.75 above 272K input); text-embedding-3-small 0.02 input.
 * Cached-input discounts are deliberately ignored: a conservative estimate
 * must never depend on cache hits.
 */
export const EVAL_RATE_CARDS: Readonly<Record<string, RateCard>> = Object.freeze({
  'gpt-6-luna': {
    model: 'gpt-6-luna',
    inputNanoPerToken: 100,
    outputNanoPerToken: 500,
    longContextInputNanoPerToken: 200,
    longContextOutputNanoPerToken: 750,
    longContextThresholdTokens: 272_000,
    source: 'https://platform.openai.com/docs/pricing',
    verifiedOn: '2026-12-01',
    notes: 'Standard tier, short context <=272K input tokens; cached input ignored.'
  },
  'gpt-4.1-mini': {
    model: 'gpt-4.1-mini',
    inputNanoPerToken: 400,
    outputNanoPerToken: 1600,
    longContextInputNanoPerToken: 400,
    longContextOutputNanoPerToken: 1600,
    longContextThresholdTokens: Number.MAX_SAFE_INTEGER,
    source: 'https://platform.openai.com/docs/pricing',
    verifiedOn: '2026-12-01',
    notes: 'Rollback model only; no long-context tier published.'
  },
  'text-embedding-3-small': {
    model: 'text-embedding-3-small',
    inputNanoPerToken: 20,
    outputNanoPerToken: 0,
    longContextInputNanoPerToken: 20,
    longContextOutputNanoPerToken: 0,
    longContextThresholdTokens: Number.MAX_SAFE_INTEGER,
    source: 'https://platform.openai.com/docs/pricing',
    verifiedOn: '2026-12-01',
    notes: 'Embeddings bill input tokens only.'
  }
});

export function rateCardFor(model: string): RateCard | null {
  return Object.hasOwn(EVAL_RATE_CARDS, model) ? EVAL_RATE_CARDS[model] : null;
}

export type EvalSpendErrorCode =
  | 'guard_misconfigured'
  | 'ledger_invalid'
  | 'ledger_missing'
  | 'mission_mismatch'
  | 'limit_mismatch'
  | 'limit_expansion_required'
  | 'limit_already_expanded'
  | 'rate_unknown'
  | 'output_unbounded'
  | 'reasoning_unbounded'
  | 'budget_exhausted'
  | 'lock_timeout'
  | 'reservation_missing';

/** Sanitized budget rejection raised before any request is sent. */
export class EvalSpendError extends Error {
  readonly code: EvalSpendErrorCode;
  readonly detail: string;
  constructor(code: EvalSpendErrorCode, detail: string) {
    super('Avaliação paga bloqueada (' + code + '): ' + detail);
    this.name = 'EvalSpendError';
    this.code = code;
    this.detail = detail;
  }
}

export type LedgerEntry = {
  id: string;
  state: 'reserved' | 'settled' | 'unreconciled';
  operation: PaidOperation;
  model: string;
  attempt: number;
  sha: string | null;
  scenario: string | null;
  createdAt: string;
  updatedAt: string;
  inputRateNanoPerToken: number;
  outputRateNanoPerToken: number;
  reservedInputTokens: number;
  reservedOutputTokens: number;
  observedInputTokens: number | null;
  observedOutputTokens: number | null;
  reservedNanoUsd: number;
  settledNanoUsd: number | null;
  note: string | null;
};

export type LedgerDoc = {
  schemaVersion: number;
  missionId: string;
  limitNanoUsd: number;
  revision: number;
  createdAt: string;
  updatedAt: string;
  /** Conservative historical consumption recorded before this mission started. */
  preMissionNanoUsd: number;
  entries: LedgerEntry[];
  checksum: string;
};

export type LedgerStatus = {
  missionId: string;
  limitNanoUsd: number;
  preMissionNanoUsd: number;
  settledNanoUsd: number;
  pendingNanoUsd: number;
  committedNanoUsd: number;
  availableNanoUsd: number;
  reservedCount: number;
  settledCount: number;
  unreconciledCount: number;
  revision: number;
  updatedAt: string;
};

export type ReserveRequest = {
  operation: PaidOperation;
  model: string;
  /** Conservative upper bound of billable input tokens (never an average). */
  inputTokensUpperBound: number;
  /** Upper bound of billable output tokens, including reasoning. */
  outputTokensUpperBound: number;
  sha?: string | null;
  scenario?: string | null;
  /** Stable key of the logical call; retries get their own reservation. */
  callKey?: string | null;
};

export type Reservation = {
  id: string;
  reservedNanoUsd: number;
  inputRateNanoPerToken: number;
  outputRateNanoPerToken: number;
  availableNanoUsd: number;
};

function defaultLedgerDir(): string {
  const base = process.env.LOCALAPPDATA || process.env.XDG_STATE_HOME || os.homedir();
  return path.join(base, 'suportai-eval');
}

export function defaultLedgerPath(): string {
  return path.join(defaultLedgerDir(), 'eval-spend-ledger.json');
}

function anchorPathFor(ledgerPath: string): string {
  return ledgerPath + '.anchor';
}

/**
 * Non-authoritative companion of the ledger. It detects a deleted ledger and
 * records the explicitly authorized ceiling extension. The ledger itself
 * remains the only source of truth for balances.
 */
export type LedgerAnchor = {
  schemaVersion: number;
  missionId: string;
  limitNanoUsd: number;
  createdAt: string;
  grants: LimitGrant[];
};

/** One explicitly authorized ceiling extension. Only one is allowed. */
export type LimitGrant = {
  authorizationId: string;
  fromNanoUsd: number;
  toNanoUsd: number;
  grantedAt: string;
};

function sleepSync(ms: number): void {
  // Blocking sleep without timers; the ledger uses synchronous file I/O.
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function nowIso(): string {
  return new Date().toISOString();
}

function canonicalBody(doc: Omit<LedgerDoc, 'checksum'>) {
  return {
    schemaVersion: doc.schemaVersion,
    missionId: doc.missionId,
    limitNanoUsd: doc.limitNanoUsd,
    revision: doc.revision,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
    preMissionNanoUsd: doc.preMissionNanoUsd,
    entries: doc.entries.map(entry => ({
      id: entry.id,
      state: entry.state,
      operation: entry.operation,
      model: entry.model,
      attempt: entry.attempt,
      sha: entry.sha,
      scenario: entry.scenario,
      createdAt: entry.createdAt,
      updatedAt: entry.updatedAt,
      inputRateNanoPerToken: entry.inputRateNanoPerToken,
      outputRateNanoPerToken: entry.outputRateNanoPerToken,
      reservedInputTokens: entry.reservedInputTokens,
      reservedOutputTokens: entry.reservedOutputTokens,
      observedInputTokens: entry.observedInputTokens,
      observedOutputTokens: entry.observedOutputTokens,
      reservedNanoUsd: entry.reservedNanoUsd,
      settledNanoUsd: entry.settledNanoUsd,
      note: entry.note
    }))
  };
}

function checksumOf(doc: Omit<LedgerDoc, 'checksum'>): string {
  return createHash('sha256').update(JSON.stringify(canonicalBody(doc))).digest('hex');
}

const VALID_STATES = new Set(['reserved', 'settled', 'unreconciled']);
const VALID_OPERATIONS = new Set<string>([
  'generation',
  'semantic_interpretation',
  'independent_review',
  'entailment_audit',
  'classification',
  'embedding'
]);

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function normalizeEntry(raw: unknown): LedgerEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Record<string, unknown>;
  if (typeof value.id !== 'string' || !value.id) return null;
  if (typeof value.state !== 'string' || !VALID_STATES.has(value.state)) return null;
  if (typeof value.operation !== 'string' || !VALID_OPERATIONS.has(value.operation)) return null;
  if (typeof value.model !== 'string' || !value.model) return null;
  if (!isNonNegativeInteger(value.attempt) || value.attempt < 1) return null;
  if (!isNonNegativeInteger(value.inputRateNanoPerToken)) return null;
  if (!isNonNegativeInteger(value.outputRateNanoPerToken)) return null;
  if (!isNonNegativeInteger(value.reservedInputTokens)) return null;
  if (!isNonNegativeInteger(value.reservedOutputTokens)) return null;
  if (!isNonNegativeInteger(value.reservedNanoUsd)) return null;
  if (value.settledNanoUsd !== null && !isNonNegativeInteger(value.settledNanoUsd)) return null;
  if (value.observedInputTokens !== null && !isNonNegativeInteger(value.observedInputTokens)) return null;
  if (value.observedOutputTokens !== null && !isNonNegativeInteger(value.observedOutputTokens)) return null;
  if (typeof value.createdAt !== 'string' || typeof value.updatedAt !== 'string') return null;
  return {
    id: value.id,
    state: value.state as LedgerEntry['state'],
    operation: value.operation as PaidOperation,
    model: value.model,
    attempt: value.attempt,
    sha: typeof value.sha === 'string' ? value.sha : null,
    scenario: typeof value.scenario === 'string' ? value.scenario : null,
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
    inputRateNanoPerToken: value.inputRateNanoPerToken,
    outputRateNanoPerToken: value.outputRateNanoPerToken,
    reservedInputTokens: value.reservedInputTokens,
    reservedOutputTokens: value.reservedOutputTokens,
    observedInputTokens: (value.observedInputTokens as number | null) ?? null,
    observedOutputTokens: (value.observedOutputTokens as number | null) ?? null,
    reservedNanoUsd: value.reservedNanoUsd,
    settledNanoUsd: (value.settledNanoUsd as number | null) ?? null,
    note: typeof value.note === 'string' ? value.note : null
  };
}

export function computeStatus(doc: LedgerDoc): LedgerStatus {
  let settled = 0;
  let pending = 0;
  let reservedCount = 0;
  let settledCount = 0;
  let unreconciledCount = 0;
  for (const entry of doc.entries) {
    if (entry.state === 'settled') {
      settled += entry.settledNanoUsd ?? 0;
      settledCount++;
    } else {
      // A reservation survives failures and interrupted processes until it can
      // be reconciled safely; it must keep reducing the available balance.
      pending += entry.reservedNanoUsd;
      if (entry.state === 'reserved') reservedCount++;
      else unreconciledCount++;
    }
  }
  const committed = doc.preMissionNanoUsd + settled + pending;
  return {
    missionId: doc.missionId,
    limitNanoUsd: doc.limitNanoUsd,
    preMissionNanoUsd: doc.preMissionNanoUsd,
    settledNanoUsd: settled,
    pendingNanoUsd: pending,
    committedNanoUsd: committed,
    availableNanoUsd: Math.max(0, doc.limitNanoUsd - committed),
    reservedCount,
    settledCount,
    unreconciledCount,
    revision: doc.revision,
    updatedAt: doc.updatedAt
  };
}

export type LedgerOptions = {
  path?: string;
  missionId?: string;
  limitNanoUsd?: number;
  sha?: string | null;
  scenario?: string | null;
  /**
   * Explicit authorization to create a brand-new mission ledger. Defaults to
   * false so a missing ledger fails closed instead of silently resetting the
   * cumulative mission budget on another machine.
   */
  createIfMissing?: boolean;
};

export class EvalSpendLedger {
  readonly ledgerPath: string;
  readonly missionId: string;
  readonly limitNanoUsd: number;
  private readonly sha: string | null;
  private readonly scenario: string | null;
  private readonly createIfMissing: boolean;

  constructor(options: LedgerOptions = {}) {
    this.ledgerPath = options.path ?? defaultLedgerPath();
    this.missionId = options.missionId ?? EVAL_SPEND_MISSION_ID;
    this.limitNanoUsd = options.limitNanoUsd ?? EVAL_SPEND_LIMIT_NANO_USD;
    this.sha = options.sha ?? null;
    this.scenario = options.scenario ?? null;
    this.createIfMissing = options.createIfMissing === true;
    if (!Number.isSafeInteger(this.limitNanoUsd) || this.limitNanoUsd <= 0) {
      throw new EvalSpendError('guard_misconfigured', 'invalid ledger limit');
    }
    if (this.limitNanoUsd > EVAL_SPEND_LIMIT_NANO_USD) {
      // The mission ceiling is absolute; a larger local limit is a bypass.
      throw new EvalSpendError('limit_mismatch', 'configured limit exceeds the authorized ceiling');
    }
    if (!this.missionId) throw new EvalSpendError('guard_misconfigured', 'missing mission identifier');
  }

  status(): LedgerStatus {
    return computeStatus(this.readTransaction(doc => doc));
  }

  /**
   * Applies the single explicitly authorized extension from US$ 0,80 to
   * US$ 1,10. It never creates a ledger, preserves every entry and reservation,
   * rejects a second extension and records the grant in the anchor.
   */
  expandLimit(params: {authorizationId: string}): LedgerStatus {
    const authorizationId = params?.authorizationId?.trim();
    if (!authorizationId || !/^[a-z0-9][a-z0-9._-]{2,120}$/i.test(authorizationId)) {
      throw new EvalSpendError('guard_misconfigured', 'invalid extension authorization identifier');
    }
    if (this.limitNanoUsd !== EVAL_SPEND_LIMIT_NANO_USD) {
      throw new EvalSpendError('guard_misconfigured', 'the extension must run with the authorized ceiling configured');
    }
    // The physical ledger must already exist: an extension is never a bootstrap.
    if (!fs.existsSync(this.ledgerPath)) {
      throw new EvalSpendError('ledger_missing', 'the mission ledger does not exist; an extension cannot create it');
    }
    return this.withLock(() => {
      const doc = this.load();
      const anchor = this.readAnchor();
      if (doc.limitNanoUsd === EVAL_SPEND_LIMIT_NANO_USD) {
        // An interruption between the ledger write and the anchor write leaves
        // the extension applied but unrecorded. Repair the audit record without
        // ever changing the limit or adding a second grant.
        if (!anchor?.grants.length) {
          this.writeAnchor({
            schemaVersion: EVAL_SPEND_SCHEMA_VERSION,
            missionId: doc.missionId,
            limitNanoUsd: doc.limitNanoUsd,
            createdAt: anchor?.createdAt ?? doc.createdAt,
            grants: [{
              authorizationId,
              fromNanoUsd: EVAL_SPEND_PREVIOUS_LIMIT_NANO_USD,
              toNanoUsd: EVAL_SPEND_LIMIT_NANO_USD,
              grantedAt: nowIso()
            }]
          });
        }
        throw new EvalSpendError('limit_already_expanded', 'the mission limit was already extended');
      }
      if (doc.limitNanoUsd !== EVAL_SPEND_PREVIOUS_LIMIT_NANO_USD) {
        throw new EvalSpendError('limit_mismatch', 'the ledger limit is not the pre-extension ceiling');
      }
      if (anchor?.grants.length) {
        throw new EvalSpendError('limit_already_expanded', 'the anchor already records the authorized extension');
      }
      const stamp = nowIso();
      const grant: LimitGrant = {
        authorizationId,
        fromNanoUsd: doc.limitNanoUsd,
        toNanoUsd: EVAL_SPEND_LIMIT_NANO_USD,
        grantedAt: stamp
      };
      doc.limitNanoUsd = EVAL_SPEND_LIMIT_NANO_USD;
      doc.revision += 1;
      doc.updatedAt = stamp;
      this.persist(doc);
      this.writeAnchor({
        schemaVersion: EVAL_SPEND_SCHEMA_VERSION,
        missionId: doc.missionId,
        limitNanoUsd: doc.limitNanoUsd,
        createdAt: anchor?.createdAt ?? doc.createdAt,
        grants: [grant]
      });
      return computeStatus(doc);
    });
  }

  reserve(request: ReserveRequest): Reservation {
    const rate = rateCardFor(request.model);
    if (!rate) throw new EvalSpendError('rate_unknown', 'no verified tariff for model ' + request.model);
    if (!isNonNegativeInteger(request.inputTokensUpperBound) || request.inputTokensUpperBound < 1) {
      throw new EvalSpendError('guard_misconfigured', 'invalid input token upper bound');
    }
    if (!isNonNegativeInteger(request.outputTokensUpperBound)) {
      throw new EvalSpendError('output_unbounded', 'output tokens have no declared upper bound');
    }
    const longContext = request.inputTokensUpperBound > rate.longContextThresholdTokens;
    const inputRate = longContext ? rate.longContextInputNanoPerToken : rate.inputNanoPerToken;
    const outputRate = longContext ? rate.longContextOutputNanoPerToken : rate.outputNanoPerToken;
    const reservedNanoUsd = request.inputTokensUpperBound * inputRate + request.outputTokensUpperBound * outputRate;
    if (!Number.isSafeInteger(reservedNanoUsd)) {
      throw new EvalSpendError('guard_misconfigured', 'reservation cost overflow');
    }
    return this.writeTransaction(doc => {
      if (doc.limitNanoUsd !== this.limitNanoUsd) {
        throw new EvalSpendError('limit_expansion_required',
          'the mission limit extension must be applied before any paid call');
      }
      const status = computeStatus(doc);
      if (reservedNanoUsd > status.availableNanoUsd) {
        throw new EvalSpendError('budget_exhausted',
          'reservation ' + reservedNanoUsd + ' nUSD exceeds available ' + status.availableNanoUsd + ' nUSD');
      }
      const callKey = request.callKey ?? `${request.operation}:${request.model}:${request.inputTokensUpperBound}`;
      const attempt = 1 + doc.entries.filter(entry => (entry.note ?? '').includes('key=' + callKey + ';')).length;
      const stamp = nowIso();
      const id = createHash('sha256')
        .update(JSON.stringify([doc.revision, stamp, request.operation, request.model, reservedNanoUsd, attempt, Math.random()]))
        .digest('hex').slice(0, 32);
      const entry: LedgerEntry = {
        id,
        state: 'reserved',
        operation: request.operation,
        model: request.model,
        attempt,
        sha: request.sha ?? this.sha,
        scenario: request.scenario ?? this.scenario,
        createdAt: stamp,
        updatedAt: stamp,
        inputRateNanoPerToken: inputRate,
        outputRateNanoPerToken: outputRate,
        reservedInputTokens: request.inputTokensUpperBound,
        reservedOutputTokens: request.outputTokensUpperBound,
        observedInputTokens: null,
        observedOutputTokens: null,
        reservedNanoUsd,
        settledNanoUsd: null,
        note: 'key=' + callKey + ';'
      };
      doc.entries.push(entry);
      doc.revision += 1;
      doc.updatedAt = stamp;
      return {
        id,
        reservedNanoUsd,
        inputRateNanoPerToken: inputRate,
        outputRateNanoPerToken: outputRate,
        availableNanoUsd: status.availableNanoUsd - reservedNanoUsd
      };
    });
  }

  /** Reconcile with provider usage. Unknown usage keeps the reservation. */
  settle(id: string, usage: {inputTokens?: number | null; outputTokens?: number | null; note?: string}): void {
    this.writeTransaction(doc => {
      const entry = doc.entries.find(candidate => candidate.id === id);
      if (!entry) throw new EvalSpendError('reservation_missing', 'unknown reservation');
      if (entry.state === 'settled') return;
      const input = usage.inputTokens;
      const output = usage.outputTokens;
      if (!isNonNegativeInteger(input) || !isNonNegativeInteger(output)) {
        entry.state = 'unreconciled';
        entry.updatedAt = nowIso();
        entry.note = (entry.note ?? '') + 'usage_unavailable;';
        doc.revision += 1;
        doc.updatedAt = entry.updatedAt;
        return;
      }
      const observed = input * entry.inputRateNanoPerToken + output * entry.outputRateNanoPerToken;
      entry.state = 'settled';
      entry.observedInputTokens = input;
      entry.observedOutputTokens = output;
      entry.settledNanoUsd = observed;
      entry.updatedAt = nowIso();
      if (observed > entry.reservedNanoUsd) {
        // Honest accounting: never under-report a provider charge. This is a
        // ceiling-violation signal that the operator must investigate.
        entry.note = (entry.note ?? '') + 'overage=' + (observed - entry.reservedNanoUsd) + ';';
      }
      if (usage.note) entry.note = (entry.note ?? '') + usage.note + ';';
      doc.revision += 1;
      doc.updatedAt = entry.updatedAt;
    });
  }

  /** Failed/interrupted calls are not free: keep the reservation unreconciled. */
  markFailed(id: string, reason: string): void {
    this.writeTransaction(doc => {
      const entry = doc.entries.find(candidate => candidate.id === id);
      if (!entry) return;
      if (entry.state === 'settled') return;
      entry.state = 'unreconciled';
      entry.updatedAt = nowIso();
      entry.note = (entry.note ?? '') + 'failure=' + reason.replace(/[^a-z0-9_]/gi, '').slice(0, 40) + ';';
      doc.revision += 1;
      doc.updatedAt = entry.updatedAt;
    });
  }

  /** Records historical consumption that predates the mission (conservative). */
  seedPreMission(nanoUsd: number, note: string): LedgerStatus {
    if (!isNonNegativeInteger(nanoUsd)) throw new EvalSpendError('guard_misconfigured', 'invalid pre-mission amount');
    return this.writeTransaction(doc => {
      if (doc.entries.length > 0) {
        throw new EvalSpendError('guard_misconfigured', 'pre-mission seed requires an unused ledger');
      }
      doc.preMissionNanoUsd = nanoUsd;
      doc.revision += 1;
      doc.updatedAt = nowIso();
      return computeStatus(doc);
    });
  }

  private readTransaction<T>(read: (doc: LedgerDoc) => T): T {
    return this.withLock(() => read(this.load()));
  }

  private writeTransaction<T>(mutate: (doc: LedgerDoc) => T): T {
    return this.withLock(() => {
      const doc = this.load();
      const result = mutate(doc);
      this.persist(doc);
      return result;
    });
  }

  private withLock<T>(run: () => T): T {
    fs.mkdirSync(path.dirname(this.ledgerPath), {recursive: true});
    const lockPath = this.ledgerPath + '.lock';
    const deadline = Date.now() + LOCK_TIMEOUT_MS;
    for (;;) {
      try {
        fs.mkdirSync(lockPath);
        break;
      } catch (error) {
        const code = (error as NodeJS.ErrnoException).code;
        if (code !== 'EEXIST') {
          // Windows can transiently report EPERM/EACCES/ENOENT while another
          // process removes the lock directory. Treat it as contention and
          // retry within the same deadline instead of failing the reservation.
          if ((code === 'EPERM' || code === 'EACCES' || code === 'ENOENT') && Date.now() <= deadline) {
            sleepSync(20);
            continue;
          }
          throw error;
        }
        let stale = false;
        try {
          const stat = fs.statSync(lockPath);
          stale = Date.now() - stat.mtimeMs > LOCK_STALE_MS;
        } catch {
          stale = false;
        }
        if (stale) {
          try {
            fs.rmSync(lockPath, {recursive: true, force: true});
          } catch {
            // Another process removed it first; retry the acquisition.
          }
          continue;
        }
        if (Date.now() > deadline) {
          throw new EvalSpendError('lock_timeout', 'the financial ledger is locked by another process');
        }
        sleepSync(20);
      }
    }
    try {
      return run();
    } finally {
      try {
        fs.rmSync(lockPath, {recursive: true, force: true});
      } catch {
        // The lock is already gone; never mask the transaction result.
      }
    }
  }

  private load(): LedgerDoc {
    const anchorPath = anchorPathFor(this.ledgerPath);
    const exists = fs.existsSync(this.ledgerPath);
    if (!exists) {
      if (fs.existsSync(anchorPath)) {
        // The mission ledger was created before and has now disappeared. Never
        // silently start a second budget.
        throw new EvalSpendError('ledger_missing', 'the mission ledger is missing but its anchor exists');
      }
      if (!this.createIfMissing) {
        // Another machine, another user or a deleted file must never recreate
        // the mission budget at zero. Bootstrap requires explicit authorization.
        throw new EvalSpendError('ledger_missing', 'the mission ledger does not exist and bootstrap is not authorized');
      }
      const createdAt = nowIso();
      const doc: LedgerDoc = {
        schemaVersion: EVAL_SPEND_SCHEMA_VERSION,
        missionId: this.missionId,
        limitNanoUsd: this.limitNanoUsd,
        revision: 0,
        createdAt,
        updatedAt: createdAt,
        preMissionNanoUsd: 0,
        entries: [],
        checksum: ''
      };
      doc.checksum = checksumOf(doc);
      this.writeAnchor({
        schemaVersion: EVAL_SPEND_SCHEMA_VERSION,
        missionId: this.missionId,
        limitNanoUsd: this.limitNanoUsd,
        createdAt,
        grants: []
      });
      this.writeDoc(doc);
      return doc;
    }
    let raw: unknown;
    try {
      raw = JSON.parse(fs.readFileSync(this.ledgerPath, 'utf8'));
    } catch {
      throw new EvalSpendError('ledger_invalid', 'the mission ledger is not valid JSON');
    }
    if (!raw || typeof raw !== 'object') throw new EvalSpendError('ledger_invalid', 'the mission ledger has no document');
    const candidate = raw as Record<string, unknown>;
    if (candidate.schemaVersion !== EVAL_SPEND_SCHEMA_VERSION) {
      throw new EvalSpendError('ledger_invalid', 'unsupported ledger schema');
    }
    if (candidate.missionId !== this.missionId) {
      throw new EvalSpendError('mission_mismatch', 'the ledger belongs to another mission');
    }
    if (candidate.limitNanoUsd !== this.limitNanoUsd &&
        !(this.limitNanoUsd === EVAL_SPEND_LIMIT_NANO_USD &&
          candidate.limitNanoUsd === EVAL_SPEND_PREVIOUS_LIMIT_NANO_USD)) {
      throw new EvalSpendError('limit_mismatch', 'the ledger limit differs from the authorized ceiling');
    }
    if (!isNonNegativeInteger(candidate.limitNanoUsd) || candidate.limitNanoUsd <= 0) {
      throw new EvalSpendError('ledger_invalid', 'invalid ledger limit');
    }
    if (!isNonNegativeInteger(candidate.revision) || !isNonNegativeInteger(candidate.preMissionNanoUsd)) {
      throw new EvalSpendError('ledger_invalid', 'invalid ledger counters');
    }
    if (typeof candidate.createdAt !== 'string' || typeof candidate.updatedAt !== 'string') {
      throw new EvalSpendError('ledger_invalid', 'invalid ledger timestamps');
    }
    if (!Array.isArray(candidate.entries)) throw new EvalSpendError('ledger_invalid', 'invalid ledger entries');
    const entries: LedgerEntry[] = [];
    for (const rawEntry of candidate.entries) {
      const entry = normalizeEntry(rawEntry);
      if (!entry) throw new EvalSpendError('ledger_invalid', 'invalid ledger entry');
      entries.push(entry);
    }
    const doc: LedgerDoc = {
      schemaVersion: EVAL_SPEND_SCHEMA_VERSION,
      missionId: this.missionId,
      // The ledger keeps the limit it was written with; the configured limit
      // only authorizes the extension. This preserves the original checksum.
      limitNanoUsd: candidate.limitNanoUsd as number,
      revision: candidate.revision,
      createdAt: candidate.createdAt,
      updatedAt: candidate.updatedAt,
      preMissionNanoUsd: candidate.preMissionNanoUsd,
      entries,
      checksum: typeof candidate.checksum === 'string' ? candidate.checksum : ''
    };
    if (doc.checksum !== checksumOf(doc)) {
      throw new EvalSpendError('ledger_invalid', 'the mission ledger checksum does not match');
    }
    return doc;
  }

  private persist(doc: LedgerDoc): void {
    const next: LedgerDoc = {...doc, checksum: ''};
    next.checksum = checksumOf(next);
    this.writeDoc(next);
  }

  private readAnchor(): LedgerAnchor | null {
    const anchorPath = anchorPathFor(this.ledgerPath);
    if (!fs.existsSync(anchorPath)) return null;
    try {
      const raw = JSON.parse(fs.readFileSync(anchorPath, 'utf8')) as Record<string, unknown>;
      if (!raw || raw.missionId !== this.missionId || typeof raw.createdAt !== 'string') return null;
      const rawGrants = raw.grants === undefined ? [] : raw.grants;
      if (!Array.isArray(rawGrants)) return null;
      const grants: LimitGrant[] = [];
      for (const value of rawGrants) {
        if (!value || typeof value !== 'object') return null;
        const grant = value as Record<string, unknown>;
        if (typeof grant.authorizationId !== 'string' || !grant.authorizationId ||
            !isNonNegativeInteger(grant.fromNanoUsd) || !isNonNegativeInteger(grant.toNanoUsd) ||
            typeof grant.grantedAt !== 'string') return null;
        grants.push({
          authorizationId: grant.authorizationId,
          fromNanoUsd: grant.fromNanoUsd,
          toNanoUsd: grant.toNanoUsd,
          grantedAt: grant.grantedAt
        });
      }
      return {
        schemaVersion: EVAL_SPEND_SCHEMA_VERSION,
        missionId: raw.missionId as string,
        limitNanoUsd: isNonNegativeInteger(raw.limitNanoUsd) ? raw.limitNanoUsd : EVAL_SPEND_PREVIOUS_LIMIT_NANO_USD,
        createdAt: raw.createdAt,
        grants
      };
    } catch {
      return null;
    }
  }

  private writeAnchor(anchor: LedgerAnchor): void {
    const anchorPath = anchorPathFor(this.ledgerPath);
    const temp = anchorPath + '.' + process.pid + '.tmp';
    fs.writeFileSync(temp, JSON.stringify(anchor) + '\n', {mode: 0o600});
    fs.renameSync(temp, anchorPath);
  }

  private writeDoc(doc: LedgerDoc): void {
    const temp = this.ledgerPath + '.' + process.pid + '.tmp';
    fs.writeFileSync(temp, JSON.stringify(doc, null, 2) + '\n', {mode: 0o600});
    fs.renameSync(temp, this.ledgerPath);
  }
}

/* ------------------------------------------------------------------ */
/* Guarded provider client                                             */
/* ------------------------------------------------------------------ */

export type EvalGuardConfig = {
  ledgerPath: string;
  missionId: string;
  limitNanoUsd: number;
  sha: string | null;
  scenario: string | null;
  /** Only tests may authorize creating a brand-new ledger. */
  createIfMissing?: boolean;
};

/** Enforcement is opt-in so production keeps its current behavior. */
export function evalGuardConfig(env: Record<string, string | undefined> = process.env): EvalGuardConfig | null {
  const enabled = env.EVAL_SPEND_GUARD === 'true' || env.EVAL_SPEND_GUARD === '1';
  if (!enabled) return null;
  const rawLimit = env.EVAL_SPEND_LIMIT_NANO_USD;
  let limitNanoUsd = EVAL_SPEND_LIMIT_NANO_USD;
  if (rawLimit !== undefined && rawLimit !== '') {
    if (!/^[0-9]+$/.test(rawLimit)) {
      throw new EvalSpendError('guard_misconfigured', 'EVAL_SPEND_LIMIT_NANO_USD must be an integer');
    }
    limitNanoUsd = Number(rawLimit);
  }
  return {
    ledgerPath: env.EVAL_SPEND_LEDGER?.trim() || defaultLedgerPath(),
    missionId: env.EVAL_SPEND_MISSION_ID?.trim() || EVAL_SPEND_MISSION_ID,
    limitNanoUsd,
    sha: env.EVAL_CALL_SHA?.trim() || null,
    scenario: env.EVAL_CALL_SCENARIO?.trim() || null,
    createIfMissing: false
  };
}

/** Extra request-option field used only for ledger traceability. */
export type EvalCallOptions = {evalOperation?: PaidOperation};

/**
 * Declares the ledger operation for a paid request without widening the SDK
 * request-options type at every call site.
 */
export function evalCall<T extends object>(options: T & EvalCallOptions): T & EvalCallOptions {
  return options;
}

/** Conservative upper bound: billable tokens never exceed serialized bytes. */
export function tokenUpperBound(value: unknown): number {
  let serialized: string;
  try {
    serialized = JSON.stringify(value) ?? '';
  } catch {
    serialized = String(value);
  }
  return Buffer.byteLength(serialized, 'utf8') + 64;
}

export type ChatPayloadLike = {
  model?: string;
  messages?: unknown;
  tools?: unknown;
  response_format?: unknown;
  max_tokens?: number | null;
  max_completion_tokens?: number | null;
  reasoning_effort?: string | null;
};

export type PlannedCall = {
  model: string;
  operation: PaidOperation;
  inputTokensUpperBound: number;
  outputTokensUpperBound: number;
};

/**
 * Derives the reservation from the full request payload. Chat framing and tool
 * schemas are billed as input, so their bytes are part of the bound.
 */
export function planChatCall(params: ChatPayloadLike, operation: PaidOperation): PlannedCall {
  if (!params.model) throw new EvalSpendError('guard_misconfigured', 'request without model');
  if (!rateCardFor(params.model)) throw new EvalSpendError('rate_unknown', 'no verified tariff for model ' + params.model);
  const output = params.max_completion_tokens ?? params.max_tokens ?? null;
  if (!isNonNegativeInteger(output) || output <= 0) {
    throw new EvalSpendError('output_unbounded', 'chat request without a declared output token limit');
  }
  if (params.reasoning_effort !== undefined && params.reasoning_effort !== null && params.reasoning_effort !== 'none') {
    // Reasoning tokens are billed as output but have no separate declared
    // ceiling; without one the maximum cost cannot be proven.
    throw new EvalSpendError('reasoning_unbounded', 'reasoning tokens require a declared ceiling');
  }
  const messages = Array.isArray(params.messages) ? params.messages.length : 0;
  const tools = Array.isArray(params.tools) ? params.tools.length : 0;
  const framing = 32 + messages * 16 + tools * 24;
  return {
    model: params.model,
    operation,
    inputTokensUpperBound: tokenUpperBound(params) + framing,
    outputTokensUpperBound: output
  };
}

export function planEmbeddingCall(
  params: {model?: string; input?: unknown},
  operation: PaidOperation = 'embedding'
): PlannedCall {
  if (!params.model) throw new EvalSpendError('guard_misconfigured', 'embedding request without model');
  if (!rateCardFor(params.model)) throw new EvalSpendError('rate_unknown', 'no verified tariff for model ' + params.model);
  return {
    model: params.model,
    operation,
    inputTokensUpperBound: tokenUpperBound(params) + 16,
    outputTokensUpperBound: 0
  };
}

type UsageLike = {prompt_tokens?: number | null; completion_tokens?: number | null} | undefined | null;
type AnyRecord = Record<PropertyKey, unknown>;
type CreateLike = (params: AnyRecord, options?: AnyRecord) => Promise<unknown>;

function readUsage(response: unknown): {inputTokens: number | null; outputTokens: number | null} {
  if (!response || typeof response !== 'object') return {inputTokens: null, outputTokens: null};
  const usage = (response as {usage?: UsageLike}).usage;
  if (!usage || typeof usage !== 'object') return {inputTokens: null, outputTokens: null};
  const input = usage.prompt_tokens;
  const output = usage.completion_tokens;
  return {
    inputTokens: typeof input === 'number' && Number.isFinite(input) ? input : null,
    outputTokens: typeof output === 'number' && Number.isFinite(output) ? output : null
  };
}

/** Embedding responses bill input only; they never report completion tokens. */
function embeddingUsage(response: unknown): {inputTokens: number | null; outputTokens: number | null} {
  const usage = readUsage(response);
  if (usage.inputTokens === null) return usage;
  return {inputTokens: usage.inputTokens, outputTokens: usage.outputTokens ?? 0};
}

function failureReason(error: unknown): string {
  if (!error || typeof error !== 'object') return 'unknown_error';
  const candidate = error as {name?: unknown; status?: unknown; code?: unknown};
  if (typeof candidate.status === 'number') return 'provider_status_' + candidate.status;
  if (typeof candidate.code === 'string') return 'provider_' + candidate.code;
  if (typeof candidate.name === 'string') return candidate.name;
  return 'unknown_error';
}

function guardedCreate(
  create: CreateLike,
  ledger: EvalSpendLedger,
  plan: (params: AnyRecord, operation: PaidOperation) => PlannedCall,
  defaultOperation: PaidOperation,
  usageOf: (response: unknown) => {inputTokens: number | null; outputTokens: number | null}
): CreateLike {
  return async (params: AnyRecord, options?: AnyRecord) => {
    const operation = (options?.evalOperation as PaidOperation | undefined) ?? defaultOperation;
    const planned = plan(params, operation);
    const reservation = ledger.reserve({
      operation: planned.operation,
      model: planned.model,
      inputTokensUpperBound: planned.inputTokensUpperBound,
      outputTokensUpperBound: planned.outputTokensUpperBound,
      callKey: `${planned.operation}:${planned.model}`
    });
    // Each physical attempt must hold its own reservation: disable the SDK's
    // automatic retries so they can never bypass the ledger.
    const forwarded: AnyRecord = {...(options ?? {}), maxRetries: 0};
    delete forwarded.evalOperation;
    let response: unknown;
    try {
      response = await create(params, forwarded);
    } catch (error) {
      ledger.markFailed(reservation.id, failureReason(error));
      throw error;
    }
    const usage = usageOf(response);
    ledger.settle(reservation.id, {
      inputTokens: usage.inputTokens,
      outputTokens: usage.outputTokens
    });
    return response;
  };
}

function bindMember(object: AnyRecord, property: PropertyKey): unknown {
  const value = Reflect.get(object, property, object);
  return typeof value === 'function' ? value.bind(object) : value;
}

/**
 * Wraps an OpenAI-compatible client so every physical chat/embedding request
 * reserves budget first. When the guard is disabled the client is returned
 * untouched, preserving production behavior and existing type contracts.
 */
export function withEvalSpendGuard<T extends object>(client: T, config: EvalGuardConfig | null = evalGuardConfig()): T {
  if (!config) return client;
  const ledger = new EvalSpendLedger({
    path: config.ledgerPath,
    missionId: config.missionId,
    limitNanoUsd: config.limitNanoUsd,
    sha: config.sha,
    scenario: config.scenario,
    createIfMissing: config.createIfMissing === true
  });
  return new Proxy(client, {
    get(object, property) {
      const value = Reflect.get(object, property, object) as unknown;
      if (property === 'chat' && value) {
        const chat = value as AnyRecord;
        const completions = chat.completions as AnyRecord | undefined;
        if (!completions) return value;
        const wrappedCompletions = new Proxy(completions, {
          get(target, key) {
            if (key === 'create') {
              return guardedCreate(
                (target.create as CreateLike).bind(target),
                ledger,
                (params, operation) => planChatCall(params as ChatPayloadLike, operation),
                'generation',
                readUsage
              );
            }
            return bindMember(target, key);
          }
        });
        return new Proxy(chat, {
          get(target, key) {
            if (key === 'completions') return wrappedCompletions;
            return bindMember(target, key);
          }
        });
      }
      if (property === 'embeddings' && value) {
        const embeddings = value as AnyRecord;
        return new Proxy(embeddings, {
          get(target, key) {
            if (key === 'create') {
              return guardedCreate(
                (target.create as CreateLike).bind(target),
                ledger,
                (params, operation) => planEmbeddingCall(params as {model?: string; input?: unknown},
                  operation === 'generation' ? 'embedding' : operation),
                'embedding',
                embeddingUsage
              );
            }
            return bindMember(target, key);
          }
        });
      }
      return bindMember(object as AnyRecord, property);
    }
  });
}
